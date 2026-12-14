import { ErrorWithCode } from "@calcom/lib/errors";
import type { PrismaClient } from "@calcom/prisma";
import { Prisma } from "@calcom/prisma/client";
import { SchedulingType } from "@calcom/prisma/enums";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CompanyEventTypeRepository } from "./CompanyEventTypeRepository";

const prismaMock = {
  eventType: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    deleteMany: vi.fn(),
  },
  eventTypeCustomInput: { deleteMany: vi.fn() },
  host: { deleteMany: vi.fn(), createMany: vi.fn() },
  $transaction: vi.fn(),
};

const hasKeyAtAnyDepth = (value: unknown, key: string): boolean => {
  if (typeof value !== "object" || value === null) return false;
  return Object.entries(value).some(([k, v]) => k === key || hasKeyAtAnyDepth(v, key));
};

describe("CompanyEventTypeRepository", () => {
  let repository: CompanyEventTypeRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new CompanyEventTypeRepository(prismaMock as unknown as PrismaClient);
  });

  it("lists events of a team with their host user ids and no email", async () => {
    prismaMock.eventType.findMany.mockResolvedValue([]);

    await repository.findManyByTeamIdIncludeHosts(1);

    const args = prismaMock.eventType.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ teamId: 1 });
    expect(args.select.hosts).toEqual({ select: { userId: true } });
    expect(hasKeyAtAnyDepth(args, "email")).toBe(false);
    expect(hasKeyAtAnyDepth(args, "include")).toBe(false);
  });

  it("finds an event with its team flag", async () => {
    prismaMock.eventType.findUnique.mockResolvedValue({ id: 5, teamId: 1, team: { isCompany: true } });
    expect(await repository.findByIdIncludeTeam(5)).toEqual({ id: 5, teamId: 1, team: { isCompany: true } });
    expect(prismaMock.eventType.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 5 } })
    );
  });

  it("finds an event by team id and slug", async () => {
    prismaMock.eventType.findFirst.mockResolvedValue({ id: 5, hidden: false });
    await repository.findByTeamIdAndSlug({ teamId: 1, slug: "intro" });
    expect(prismaMock.eventType.findFirst).toHaveBeenCalledWith({
      where: { teamId: 1, slug: "intro" },
      select: { id: true, hidden: true },
    });
  });

  it("finds an event id by company slug and event slug, scoped to a company", async () => {
    prismaMock.eventType.findFirst.mockResolvedValue({ id: 5 });
    await repository.findIdByTeamSlugAndSlug({ teamSlug: "acme", slug: "intro" });
    expect(prismaMock.eventType.findFirst).toHaveBeenCalledWith({
      where: { slug: "intro", team: { slug: "acme", isCompany: true } },
      select: { id: true },
    });
  });

  describe("create", () => {
    const input = {
      teamId: 1,
      title: "Intro",
      slug: "intro",
      length: 30,
      locations: [{ type: "phone" as const }],
    };

    it("creates a round-robin event without owner, users or userId", async () => {
      prismaMock.eventType.create.mockResolvedValue({ id: 5 });

      await repository.create(input);

      const { data } = prismaMock.eventType.create.mock.calls[0][0];
      expect(data.schedulingType).toBe(SchedulingType.ROUND_ROBIN);
      expect(data.team).toEqual({ connect: { id: 1 } });
      expect(data.locations).toEqual([{ type: "phone" }]);
      for (const key of ["owner", "users", "userId"]) expect(key in data).toBe(false);
    });

    it("maps a unique violation to company_event_slug_taken", async () => {
      prismaMock.eventType.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError("unique", { code: "P2002", clientVersion: "x" })
      );

      const error = await repository.create(input).catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ErrorWithCode);
      expect((error as ErrorWithCode).message).toBe("company_event_slug_taken");
    });

    it("rethrows other errors", async () => {
      const boom = new Error("boom");
      prismaMock.eventType.create.mockRejectedValue(boom);
      await expect(repository.create(input)).rejects.toBe(boom);
    });
  });

  it("deletes custom inputs and the event in one transaction and returns the count", async () => {
    prismaMock.eventTypeCustomInput.deleteMany.mockReturnValue("inputs-op");
    prismaMock.eventType.deleteMany.mockReturnValue("event-op");
    prismaMock.$transaction.mockResolvedValue([{ count: 0 }, { count: 1 }]);

    const count = await repository.deleteByIdAndTeamId({ id: 5, teamId: 1 });

    expect(prismaMock.eventTypeCustomInput.deleteMany).toHaveBeenCalledWith({
      where: { eventTypeId: 5, eventType: { teamId: 1 } },
    });
    expect(prismaMock.eventType.deleteMany).toHaveBeenCalledWith({ where: { id: 5, teamId: 1 } });
    expect(prismaMock.$transaction).toHaveBeenCalledWith(["inputs-op", "event-op"]);
    expect(count).toBe(1);
  });

  it("replaces hosts with skipDuplicates in one transaction", async () => {
    prismaMock.host.deleteMany.mockReturnValue("delete-op");
    prismaMock.host.createMany.mockReturnValue("create-op");
    prismaMock.$transaction.mockResolvedValue([]);

    await repository.replaceHosts({
      eventTypeId: 5,
      hosts: [
        { userId: 7, memberId: 11 },
        { userId: 8, memberId: 12 },
      ],
    });

    expect(prismaMock.host.deleteMany).toHaveBeenCalledWith({
      where: { eventTypeId: 5, userId: { notIn: [7, 8] } },
    });
    expect(prismaMock.host.createMany).toHaveBeenCalledWith({
      data: [
        { eventTypeId: 5, userId: 7, memberId: 11, isFixed: false, priority: 2, weight: 100 },
        { eventTypeId: 5, userId: 8, memberId: 12, isFixed: false, priority: 2, weight: 100 },
      ],
      skipDuplicates: true,
    });
    expect(prismaMock.$transaction).toHaveBeenCalledWith(["delete-op", "create-op"]);
  });

  it("removes every host when the list is empty", async () => {
    prismaMock.$transaction.mockResolvedValue([]);
    await repository.replaceHosts({ eventTypeId: 5, hosts: [] });
    expect(prismaMock.host.deleteMany).toHaveBeenCalledWith({
      where: { eventTypeId: 5, userId: { notIn: [] } },
    });
  });
});
