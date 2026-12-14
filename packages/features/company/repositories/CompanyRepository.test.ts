import type { PrismaClient } from "@calcom/prisma";
import { MembershipRole } from "@calcom/prisma/enums";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CompanyRepository } from "./CompanyRepository";

const prismaMock = {
  team: {
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  membership: {
    findFirst: vi.fn(),
    createMany: vi.fn(),
    deleteMany: vi.fn(),
    updateMany: vi.fn(),
    findMany: vi.fn(),
  },
  host: { deleteMany: vi.fn() },
  $transaction: vi.fn(),
  user: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
  },
};

const teamRow = {
  id: 1,
  name: "Acme",
  slug: "acme",
  logoUrl: null,
  brandColor: "#112233",
  darkBrandColor: null,
};

const hasKeyAtAnyDepth = (value: unknown, key: string): boolean => {
  if (typeof value !== "object" || value === null) return false;
  return Object.entries(value).some(([k, v]) => k === key || hasKeyAtAnyDepth(v, key));
};

describe("CompanyRepository", () => {
  let repository: CompanyRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new CompanyRepository(prismaMock as unknown as PrismaClient);
  });

  describe("findFirst", () => {
    it("filters on isCompany and returns a DTO", async () => {
      prismaMock.team.findFirst.mockResolvedValue(teamRow);

      const result = await repository.findFirst();

      expect(prismaMock.team.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { isCompany: true } })
      );
      expect(result).toEqual(teamRow);
    });

    it("returns null when there is no company", async () => {
      prismaMock.team.findFirst.mockResolvedValue(null);
      expect(await repository.findFirst()).toBeNull();
    });

    it("maps a null slug to an empty string", async () => {
      prismaMock.team.findFirst.mockResolvedValue({ ...teamRow, slug: null });
      expect((await repository.findFirst())?.slug).toBe("");
    });
  });

  describe("findFirstIncludeMembers", () => {
    it("filters on isCompany and maps members", async () => {
      prismaMock.team.findFirst.mockResolvedValue({
        ...teamRow,
        members: [
          {
            showOnCompanyPage: false,
            user: {
              id: 7,
              name: "Ana",
              username: "ana",
              email: "ana@example.com",
              avatarUrl: null,
              locked: false,
            },
          },
        ],
      });

      const result = await repository.findFirstIncludeMembers();

      expect(prismaMock.team.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { isCompany: true } })
      );
      expect(result?.members).toEqual([
        {
          userId: 7,
          name: "Ana",
          username: "ana",
          email: "ana@example.com",
          avatarUrl: null,
          locked: false,
          showOnCompanyPage: false,
        },
      ]);
    });

    it("returns null when there is no company", async () => {
      prismaMock.team.findFirst.mockResolvedValue(null);
      expect(await repository.findFirstIncludeMembers()).toBeNull();
    });
  });

  describe("findBySlugIncludeMembers", () => {
    it("filters on isCompany and slug", async () => {
      prismaMock.team.findFirst.mockResolvedValue(null);

      const result = await repository.findBySlugIncludeMembers("acme");

      expect(result).toBeNull();
      expect(prismaMock.team.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { isCompany: true, slug: "acme" } })
      );
    });

    it("only includes accepted memberships", async () => {
      prismaMock.team.findFirst.mockResolvedValue(null);

      await repository.findBySlugIncludeMembers("acme");

      const { select } = prismaMock.team.findFirst.mock.calls[0][0];
      expect(select.members.where).toEqual({ accepted: true });
    });

    it("never selects email or the user id", async () => {
      prismaMock.team.findFirst.mockResolvedValue(null);

      await repository.findBySlugIncludeMembers("acme");

      const { select } = prismaMock.team.findFirst.mock.calls[0][0];
      expect(hasKeyAtAnyDepth(select, "email")).toBe(false);
      expect(hasKeyAtAnyDepth(select, "id")).toBe(false);
    });

    it("returns the company fields and members", async () => {
      const members = [
        {
          showOnCompanyPage: true,
          user: { name: "Ana", username: "ana", avatarUrl: null, locked: false },
        },
      ];
      prismaMock.team.findFirst.mockResolvedValue({
        name: "Acme",
        slug: "acme",
        logoUrl: null,
        brandColor: null,
        darkBrandColor: null,
        members,
      });

      const result = await repository.findBySlugIncludeMembers("acme");

      expect(result).toEqual({
        name: "Acme",
        slug: "acme",
        logoUrl: null,
        brandColor: null,
        darkBrandColor: null,
        members,
      });
    });
  });

  describe("create", () => {
    it("creates a team flagged as company", async () => {
      prismaMock.team.create.mockResolvedValue(teamRow);

      const result = await repository.create({ name: "Acme", slug: "acme" });

      expect(prismaMock.team.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: { name: "Acme", slug: "acme", isCompany: true } })
      );
      expect(result).toEqual(teamRow);
    });
  });

  describe("update", () => {
    it("updates by id and returns a DTO", async () => {
      prismaMock.team.update.mockResolvedValue(teamRow);

      const result = await repository.update(1, { name: "Acme 2" });

      expect(prismaMock.team.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 1 }, data: { name: "Acme 2" } })
      );
      expect(result).toEqual(teamRow);
    });
  });

  describe("findUserLocked", () => {
    it("returns the locked flag or null", async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce({ locked: true });
      expect(await repository.findUserLocked(7)).toBe(true);
      prismaMock.user.findUnique.mockResolvedValueOnce(null);
      expect(await repository.findUserLocked(8)).toBeNull();
    });
  });

  describe("addMember", () => {
    it("uses createMany with skipDuplicates so concurrent adds give one row", async () => {
      prismaMock.membership.createMany.mockResolvedValue({ count: 1 });

      await repository.addMember({ teamId: 1, userId: 7 });

      expect(prismaMock.membership.createMany).toHaveBeenCalledWith({
        data: [
          {
            teamId: 1,
            userId: 7,
            role: MembershipRole.MEMBER,
            accepted: true,
            showOnCompanyPage: true,
          },
        ],
        skipDuplicates: true,
      });
    });
  });

  describe("removeMember", () => {
    it("deletes the membership and the user's hosts of the team's events in one transaction", async () => {
      prismaMock.host.deleteMany.mockReturnValue("host-op");
      prismaMock.membership.deleteMany.mockReturnValue("membership-op");
      prismaMock.$transaction.mockResolvedValue([{ count: 2 }, { count: 1 }]);

      await repository.removeMember({ teamId: 1, userId: 7 });

      expect(prismaMock.host.deleteMany).toHaveBeenCalledWith({
        where: { userId: 7, eventType: { teamId: 1 } },
      });
      expect(prismaMock.membership.deleteMany).toHaveBeenCalledWith({ where: { teamId: 1, userId: 7 } });
      expect(prismaMock.$transaction).toHaveBeenCalledWith(["host-op", "membership-op"]);
    });
  });

  describe("findMembersIncludeUserState", () => {
    it("maps the membership id and never selects email", async () => {
      const user = { name: "Ana", username: "ana", avatarUrl: null, locked: false };
      prismaMock.membership.findMany.mockResolvedValue([
        { id: 11, userId: 7, showOnCompanyPage: true, user },
      ]);

      const result = await repository.findMembersIncludeUserState(1);

      expect(result).toEqual([{ membershipId: 11, userId: 7, showOnCompanyPage: true, user }]);
      expect(prismaMock.membership.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { teamId: 1, accepted: true } })
      );
      expect(hasKeyAtAnyDepth(prismaMock.membership.findMany.mock.calls[0][0], "email")).toBe(false);
    });
  });

  describe("findUserRole", () => {
    it("returns the role or null for an unknown user", async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce({ role: "ADMIN" });
      expect(await repository.findUserRole(7)).toBe("ADMIN");

      prismaMock.user.findUnique.mockResolvedValueOnce(null);
      expect(await repository.findUserRole(8)).toBeNull();
    });
  });

  describe("updateMemberVisibility", () => {
    it("returns the number of updated rows", async () => {
      prismaMock.membership.updateMany.mockResolvedValue({ count: 1 });

      const count = await repository.updateMemberVisibility({
        teamId: 1,
        userId: 7,
        showOnCompanyPage: false,
      });

      expect(count).toBe(1);
      expect(prismaMock.membership.updateMany).toHaveBeenCalledWith({
        where: { teamId: 1, userId: 7 },
        data: { showOnCompanyPage: false },
      });
    });
  });

  describe("findUsersNotInTeam", () => {
    it("searches name, email and username and excludes current members and locked users", async () => {
      prismaMock.user.findMany.mockResolvedValue([]);

      await repository.findUsersNotInTeam({ teamId: 1, search: "an", take: 10 });

      expect(prismaMock.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { name: { contains: "an", mode: "insensitive" } },
              { email: { contains: "an", mode: "insensitive" } },
              { username: { contains: "an", mode: "insensitive" } },
            ],
            locked: false,
            teams: { none: { teamId: 1 } },
          },
          orderBy: { name: "asc" },
          take: 10,
        })
      );
    });
  });

  describe("findSlugByMemberUserId", () => {
    it("only looks at company teams", async () => {
      prismaMock.membership.findFirst.mockResolvedValue({ team: { slug: "acme" } });

      const slug = await repository.findSlugByMemberUserId(7);

      expect(slug).toBe("acme");
      expect(prismaMock.membership.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 7, team: { isCompany: true } } })
      );
    });

    it("returns null when the user is not a member", async () => {
      prismaMock.membership.findFirst.mockResolvedValue(null);
      expect(await repository.findSlugByMemberUserId(7)).toBeNull();
    });
  });
});
