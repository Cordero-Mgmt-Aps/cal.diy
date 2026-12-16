import type { OutlookAppRegistrationRepository } from "@calcom/app-store/office365calendar/lib/OutlookAppRegistrationRepository";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OutlookAppRegistrationService } from "./OutlookAppRegistrationService";

const { getInheritedDefaultKeys } = vi.hoisted(() => ({ getInheritedDefaultKeys: vi.fn() }));

vi.mock("@calcom/app-store/office365calendar/lib/outlookAppRegistration", () => ({
  OUTLOOK_DEFAULT_REGISTRATION_ID: "default",
  encryptOutlookClientSecret: (plain: string) => `enc(${plain})`,
  getInheritedDefaultKeys,
}));

const createRepositoryMock = () => ({
  findById: vi.fn(),
  findAll: vi.fn(),
  findAllOptions: vi.fn(),
  findByDisplayNameInsensitive: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  countCredentialsGroupedByRegistrationId: vi.fn(),
});

const GUID = "11111111-2222-3333-4444-555555555555";

describe("OutlookAppRegistrationService", () => {
  let repository: ReturnType<typeof createRepositoryMock>;
  let service: OutlookAppRegistrationService;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = createRepositoryMock();
    getInheritedDefaultKeys.mockResolvedValue(null);
    repository.update.mockImplementation(async (id: string) => ({ id }));
    service = new OutlookAppRegistrationService({
      outlookAppRegistrationRepository: repository as unknown as OutlookAppRegistrationRepository,
    });
  });

  describe("listForAdmin", () => {
    it("counts unlinked connections on the default, sorts default first and never exposes a secret", async () => {
      repository.findAll.mockResolvedValue([
        { id: "b", displayName: "beta", clientId: GUID, tenant: "common", hasSecret: true },
        {
          id: "default",
          displayName: "Zeta default",
          clientId: "old-id",
          tenant: "common",
          hasSecret: false,
        },
        { id: "a", displayName: "Alpha", clientId: GUID, tenant: "contoso.com", hasSecret: true },
      ]);
      repository.countCredentialsGroupedByRegistrationId.mockResolvedValue(
        new Map<string | null, number>([
          ["default", 2],
          [null, 3],
          ["a", 1],
        ])
      );
      getInheritedDefaultKeys.mockResolvedValue({ clientId: "new-id", clientSecret: "plain-secret" });

      const result = await service.listForAdmin();

      expect(result.map((r) => r.id)).toEqual(["default", "a", "b"]);
      expect(result[0]).toEqual({
        id: "default",
        displayName: "Zeta default",
        clientId: "new-id",
        tenant: "common",
        hasSecret: true,
        connectionCount: 5,
        isDefault: true,
      });
      expect(result[1].connectionCount).toBe(1);
      expect(result[2].connectionCount).toBe(0);
      expect(JSON.stringify(result)).not.toMatch(/plain-secret|encryptedClientSecret|clientSecret/);
    });

    it("keeps the snapshot and reports no secret when the default has nothing to inherit", async () => {
      repository.findAll.mockResolvedValue([
        { id: "default", displayName: "Default", clientId: "old-id", tenant: "common", hasSecret: false },
      ]);
      repository.countCredentialsGroupedByRegistrationId.mockResolvedValue(new Map());

      const [dto] = await service.listForAdmin();

      expect(dto.clientId).toBe("old-id");
      expect(dto.hasSecret).toBe(false);
    });

    it("shows the stored client id when the default has its own secret", async () => {
      repository.findAll.mockResolvedValue([
        { id: "default", displayName: "Default", clientId: "own-id", tenant: "common", hasSecret: true },
      ]);
      repository.countCredentialsGroupedByRegistrationId.mockResolvedValue(new Map());
      getInheritedDefaultKeys.mockResolvedValue({ clientId: "new-id", clientSecret: "x" });

      const [dto] = await service.listForAdmin();

      expect(dto.clientId).toBe("own-id");
    });
  });

  describe("listOptions", () => {
    it("returns the repository options", async () => {
      repository.findAllOptions.mockResolvedValue([{ id: "a", displayName: "A" }]);
      expect(await service.listOptions()).toEqual([{ id: "a", displayName: "A" }]);
    });
  });

  describe("create", () => {
    const input = { displayName: "Contoso", clientId: GUID, clientSecret: "s3cret", tenant: "common" };

    it("refuses a duplicate name", async () => {
      repository.findByDisplayNameInsensitive.mockResolvedValue({ id: "x" });
      await expect(service.create(input)).rejects.toMatchObject({
        message: "outlook_registration_name_taken",
      });
      expect(repository.create).not.toHaveBeenCalled();
    });

    it("stores the encrypted secret and returns a DTO without it", async () => {
      repository.findByDisplayNameInsensitive.mockResolvedValue(null);
      repository.create.mockResolvedValue({ id: "new" });

      const dto = await service.create(input);

      expect(repository.create).toHaveBeenCalledWith({
        displayName: "Contoso",
        clientId: GUID,
        tenant: "common",
        encryptedClientSecret: "enc(s3cret)",
      });
      expect(dto).toEqual({
        id: "new",
        displayName: "Contoso",
        clientId: GUID,
        tenant: "common",
        hasSecret: true,
        connectionCount: 0,
        isDefault: false,
      });
      expect(JSON.stringify(dto)).not.toMatch(/s3cret|enc\(/);
    });
  });

  describe("update", () => {
    const stored = (overrides: Record<string, unknown> = {}) => ({
      id: "a",
      displayName: "Alpha",
      clientId: GUID,
      tenant: "common",
      encryptedClientSecret: "enc(old)",
      ...overrides,
    });

    it("throws not found for a missing row", async () => {
      repository.findById.mockResolvedValue(null);
      await expect(service.update({ id: "zz", displayName: "X" })).rejects.toMatchObject({
        message: "outlook_registration_not_found",
      });
    });

    it("refuses a name used by another row regardless of case", async () => {
      repository.findById.mockResolvedValue(stored());
      repository.findByDisplayNameInsensitive.mockResolvedValue({ id: "other" });
      await expect(service.update({ id: "a", displayName: "BETA" })).rejects.toMatchObject({
        message: "outlook_registration_name_taken",
      });
      expect(repository.update).not.toHaveBeenCalled();
    });

    it("allows changing only the case of its own name", async () => {
      repository.findById.mockResolvedValue(stored());
      await service.update({ id: "a", displayName: "ALPHA" });
      expect(repository.findByDisplayNameInsensitive).not.toHaveBeenCalled();
      expect(repository.update).toHaveBeenCalledWith("a", { displayName: "ALPHA" });
    });

    it("keeps the stored secret when the secret is empty or missing", async () => {
      repository.findById.mockResolvedValue(stored());
      await service.update({ id: "a", displayName: "Alpha", clientSecret: "" });
      await service.update({ id: "a", displayName: "Alpha" });
      for (const call of repository.update.mock.calls) {
        expect(call[1]).not.toHaveProperty("encryptedClientSecret");
        expect(call[1]).not.toHaveProperty("clientId");
      }
    });

    it("encrypts a new secret on a non-default row without touching the client id", async () => {
      repository.findById.mockResolvedValue(stored({ encryptedClientSecret: null }));
      getInheritedDefaultKeys.mockResolvedValue({ clientId: "new-id", clientSecret: "x" });
      await service.update({ id: "a", displayName: "Alpha", clientSecret: "fresh" });
      expect(repository.update).toHaveBeenCalledWith("a", {
        displayName: "Alpha",
        encryptedClientSecret: "enc(fresh)",
      });
    });

    it("writes the app keys client id together with the first secret of an inheriting default", async () => {
      repository.findById.mockResolvedValue(
        stored({ id: "default", displayName: "Default", clientId: "old-id", encryptedClientSecret: null })
      );
      getInheritedDefaultKeys.mockResolvedValue({ clientId: "new-id", clientSecret: "x" });

      await service.update({ id: "default", displayName: "Default", clientSecret: "fresh" });

      expect(repository.update).toHaveBeenCalledWith("default", {
        displayName: "Default",
        encryptedClientSecret: "enc(fresh)",
        clientId: "new-id",
      });
    });

    it("does not change the client id of a default that already has its own secret", async () => {
      repository.findById.mockResolvedValue(
        stored({ id: "default", displayName: "Default", clientId: "own-id" })
      );
      getInheritedDefaultKeys.mockResolvedValue({ clientId: "new-id", clientSecret: "x" });

      await service.update({ id: "default", displayName: "Default", clientSecret: "fresh" });

      expect(repository.update).toHaveBeenCalledWith("default", {
        displayName: "Default",
        encryptedClientSecret: "enc(fresh)",
      });
    });

    it("keeps the snapshot when the app keys have no client id", async () => {
      repository.findById.mockResolvedValue(
        stored({ id: "default", displayName: "Default", clientId: "old-id", encryptedClientSecret: null })
      );
      getInheritedDefaultKeys.mockResolvedValue(null);

      await service.update({ id: "default", displayName: "Default", clientSecret: "fresh" });

      expect(repository.update).toHaveBeenCalledWith("default", {
        displayName: "Default",
        encryptedClientSecret: "enc(fresh)",
      });
    });
  });

  describe("delete", () => {
    it("throws not found for a missing row", async () => {
      repository.findById.mockResolvedValue(null);
      await expect(service.delete("zz")).rejects.toMatchObject({ message: "outlook_registration_not_found" });
    });

    it("refuses while in use and reports the count", async () => {
      repository.findById.mockResolvedValue({ id: "a" });
      repository.countCredentialsGroupedByRegistrationId.mockResolvedValue(new Map([["a", 2]]));
      await expect(service.delete("a")).rejects.toMatchObject({
        message: "outlook_registration_in_use",
        data: { connectionCount: 2 },
      });
      expect(repository.delete).not.toHaveBeenCalled();
    });

    it("counts unlinked connections against the default", async () => {
      repository.findById.mockResolvedValue({ id: "default" });
      repository.countCredentialsGroupedByRegistrationId.mockResolvedValue(new Map([[null, 4]]));
      await expect(service.delete("default")).rejects.toMatchObject({
        message: "outlook_registration_in_use",
        data: { connectionCount: 4 },
      });
    });

    it("does not count unlinked connections against other rows", async () => {
      repository.findById.mockResolvedValue({ id: "a" });
      repository.countCredentialsGroupedByRegistrationId.mockResolvedValue(new Map([[null, 4]]));
      repository.delete.mockResolvedValue({ id: "a" });
      await service.delete("a");
      expect(repository.delete).toHaveBeenCalledWith("a");
    });
  });
});
