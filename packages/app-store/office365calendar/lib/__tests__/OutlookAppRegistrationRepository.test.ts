import type { PrismaClient } from "@calcom/prisma";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OutlookAppRegistrationRepository } from "../OutlookAppRegistrationRepository";

const prismaMock = {
  outlookAppRegistration: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  credential: { groupBy: vi.fn(), findUnique: vi.fn() },
};

const hasKeyAtAnyDepth = (value: unknown, key: string): boolean => {
  if (typeof value !== "object" || value === null) return false;
  return Object.entries(value).some(([k, v]) => k === key || hasKeyAtAnyDepth(v, key));
};

describe("OutlookAppRegistrationRepository", () => {
  let repository: OutlookAppRegistrationRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new OutlookAppRegistrationRepository(prismaMock as unknown as PrismaClient);
  });

  it("findAll maps the secret to hasSecret and does not return it", async () => {
    prismaMock.outlookAppRegistration.findMany.mockResolvedValue([
      { id: "a", displayName: "A", clientId: "c", tenant: "common", encryptedClientSecret: "cipher" },
      { id: "b", displayName: "B", clientId: "d", tenant: "common", encryptedClientSecret: null },
    ]);
    const rows = await repository.findAll();
    expect(rows).toEqual([
      { id: "a", displayName: "A", clientId: "c", tenant: "common", hasSecret: true },
      { id: "b", displayName: "B", clientId: "d", tenant: "common", hasSecret: false },
    ]);
    expect(JSON.stringify(rows)).not.toContain("cipher");
  });

  it("findAllOptions selects only id and displayName ordered by name", async () => {
    prismaMock.outlookAppRegistration.findMany.mockResolvedValue([]);
    await repository.findAllOptions();
    expect(prismaMock.outlookAppRegistration.findMany).toHaveBeenCalledWith({
      select: { id: true, displayName: true },
      orderBy: { displayName: "asc" },
    });
  });

  it("findByDisplayNameInsensitive matches case-insensitively", async () => {
    prismaMock.outlookAppRegistration.findFirst.mockResolvedValue({ id: "a" });
    await expect(repository.findByDisplayNameInsensitive("Acme")).resolves.toEqual({ id: "a" });
    expect(prismaMock.outlookAppRegistration.findFirst).toHaveBeenCalledWith({
      where: { displayName: { equals: "Acme", mode: "insensitive" } },
      select: { id: true },
    });
  });

  it("create, update and delete return only the id", async () => {
    prismaMock.outlookAppRegistration.create.mockResolvedValue({ id: "a" });
    prismaMock.outlookAppRegistration.update.mockResolvedValue({ id: "a" });
    prismaMock.outlookAppRegistration.delete.mockResolvedValue({ id: "a" });
    await repository.create({ displayName: "A", clientId: "c", tenant: "common" });
    await repository.update("a", { displayName: "B" });
    await repository.delete("a");
    expect(prismaMock.outlookAppRegistration.create.mock.calls[0][0].select).toEqual({ id: true });
    expect(prismaMock.outlookAppRegistration.update.mock.calls[0][0].select).toEqual({ id: true });
    expect(prismaMock.outlookAppRegistration.delete.mock.calls[0][0].select).toEqual({ id: true });
  });

  it("countCredentialsGroupedByRegistrationId returns a map and skips delegation credentials", async () => {
    prismaMock.credential.groupBy.mockResolvedValue([
      { outlookAppRegistrationId: null, _count: { _all: 3 } },
      { outlookAppRegistrationId: "a", _count: { _all: 1 } },
    ]);
    const counts = await repository.countCredentialsGroupedByRegistrationId();
    expect(counts.get(null)).toBe(3);
    expect(counts.get("a")).toBe(1);
    expect(prismaMock.credential.groupBy).toHaveBeenCalledWith({
      by: ["outlookAppRegistrationId"],
      where: { appId: "office365-calendar", delegationCredentialId: null },
      _count: { _all: true },
    });
  });

  it("findRegistrationIdByCredentialId returns null without a credential or link", async () => {
    prismaMock.credential.findUnique.mockResolvedValueOnce(null);
    await expect(repository.findRegistrationIdByCredentialId(1)).resolves.toBeNull();
    prismaMock.credential.findUnique.mockResolvedValueOnce({ outlookAppRegistrationId: "a" });
    await expect(repository.findRegistrationIdByCredentialId(2)).resolves.toBe("a");
  });

  it("never selects the credential key", async () => {
    prismaMock.credential.findUnique.mockResolvedValue(null);
    prismaMock.credential.groupBy.mockResolvedValue([]);
    await repository.findRegistrationIdByCredentialId(1);
    await repository.countCredentialsGroupedByRegistrationId();
    for (const call of [
      ...prismaMock.credential.findUnique.mock.calls,
      ...prismaMock.credential.groupBy.mock.calls,
    ]) {
      expect(hasKeyAtAnyDepth(call[0], "key")).toBe(false);
      expect(hasKeyAtAnyDepth(call[0], "include")).toBe(false);
    }
  });
});
