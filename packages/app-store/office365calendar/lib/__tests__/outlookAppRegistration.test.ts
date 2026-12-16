import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({
  findById: vi.fn(),
  findAllOptions: vi.fn(),
  findRegistrationIdByCredentialId: vi.fn(),
}));

vi.mock("@calcom/prisma", () => ({ default: {} }));
vi.mock("../OutlookAppRegistrationRepository", () => ({
  OutlookAppRegistrationRepository: vi.fn().mockImplementation(function () {
    return repo;
  }),
}));
vi.mock("../../../_utils/getAppKeysFromSlug", () => ({ default: vi.fn() }));

import process from "node:process";
import getAppKeysFromSlug from "../../../_utils/getAppKeysFromSlug";
import {
  decryptOutlookClientSecret,
  encryptOutlookClientSecret,
  getInheritedDefaultKeys,
  getOutlookAppKeysByRegistrationId,
  getOutlookAppKeysForCredential,
  getOutlookAppRegistrationCount,
  getOutlookAuthorityUrl,
  listOutlookAppRegistrationOptions,
} from "../outlookAppRegistration";

const mockedKeys = vi.mocked(getAppKeysFromSlug);
const ENCRYPTION_KEY = "12345678901234567890123456789012";

describe("outlookAppRegistration", () => {
  const originalKey = process.env.CALENDSO_ENCRYPTION_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CALENDSO_ENCRYPTION_KEY = ENCRYPTION_KEY;
    mockedKeys.mockResolvedValue({ client_id: "app-keys-id", client_secret: "app-keys-secret" });
  });

  afterEach(() => {
    process.env.CALENDSO_ENCRYPTION_KEY = originalKey;
  });

  it("resolves a NULL link to the default row", async () => {
    repo.findById.mockResolvedValue({
      id: "default",
      displayName: "Default",
      clientId: "snapshot",
      tenant: "common",
      encryptedClientSecret: null,
    });
    await getOutlookAppKeysByRegistrationId(null);
    expect(repo.findById).toHaveBeenCalledWith("default");
  });

  it("returns App.keys id and secret together for an inheriting default row, never the snapshot id", async () => {
    repo.findById.mockResolvedValue({
      id: "default",
      displayName: "Default",
      clientId: "stale-snapshot-id",
      tenant: "common",
      encryptedClientSecret: null,
    });
    const keys = await getOutlookAppKeysByRegistrationId(null);
    expect(keys).toEqual({
      registrationId: "default",
      clientId: "app-keys-id",
      clientSecret: "app-keys-secret",
      tenant: "common",
    });
  });

  it("throws a bad request when the inheriting row has no App.keys", async () => {
    repo.findById.mockResolvedValue({
      id: "default",
      displayName: "Default",
      clientId: "x",
      tenant: "common",
      encryptedClientSecret: null,
    });
    mockedKeys.mockResolvedValue({ client_id: "  ", client_secret: "s" });
    await expect(getOutlookAppKeysByRegistrationId(null)).rejects.toMatchObject({
      message: "outlook_registration_secret_missing",
    });
  });

  it("uses the row id, tenant and decrypted secret when the row has a secret", async () => {
    repo.findById.mockResolvedValue({
      id: "reg-1",
      displayName: "Second",
      clientId: "row-id",
      tenant: "contoso.onmicrosoft.com",
      encryptedClientSecret: encryptOutlookClientSecret("row-secret"),
    });
    const keys = await getOutlookAppKeysByRegistrationId("reg-1");
    expect(keys).toEqual({
      registrationId: "reg-1",
      clientId: "row-id",
      clientSecret: "row-secret",
      tenant: "contoso.onmicrosoft.com",
    });
  });

  it("falls back to App.keys with tenant common when there is no default row", async () => {
    repo.findById.mockResolvedValue(null);
    const keys = await getOutlookAppKeysByRegistrationId(null);
    expect(keys).toEqual({
      registrationId: null,
      clientId: "app-keys-id",
      clientSecret: "app-keys-secret",
      tenant: "common",
    });
  });

  it("throws not found for an unknown explicit id", async () => {
    repo.findById.mockResolvedValue(null);
    await expect(getOutlookAppKeysByRegistrationId("missing")).rejects.toMatchObject({
      message: "outlook_registration_not_found",
    });
  });

  it("resolves keys for a credential through its linked registration", async () => {
    repo.findRegistrationIdByCredentialId.mockResolvedValue("reg-1");
    repo.findById.mockResolvedValue({
      id: "reg-1",
      displayName: "Second",
      clientId: "row-id",
      tenant: "common",
      encryptedClientSecret: encryptOutlookClientSecret("row-secret"),
    });
    const keys = await getOutlookAppKeysForCredential(7);
    expect(repo.findRegistrationIdByCredentialId).toHaveBeenCalledWith(7);
    expect(keys.registrationId).toBe("reg-1");
  });

  it("puts the tenant into the authority url", () => {
    expect(getOutlookAuthorityUrl("common", "authorize")).toBe(
      "https://login.microsoftonline.com/common/oauth2/v2.0/authorize"
    );
    expect(getOutlookAuthorityUrl("a/b", "token")).toBe(
      "https://login.microsoftonline.com/a%2Fb/oauth2/v2.0/token"
    );
  });

  it("round-trips a secret through encryption", () => {
    const cipher = encryptOutlookClientSecret("s3cret");
    expect(cipher).not.toContain("s3cret");
    expect(decryptOutlookClientSecret(cipher)).toBe("s3cret");
  });

  it("throws when the encryption key is missing", () => {
    delete process.env.CALENDSO_ENCRYPTION_KEY;
    expect(() => encryptOutlookClientSecret("x")).toThrow("encryption_key_missing");
    expect(() => decryptOutlookClientSecret("a:b")).toThrow("encryption_key_missing");
  });

  it("returns null instead of throwing when App.keys are empty or invalid", async () => {
    mockedKeys.mockResolvedValue({});
    await expect(getInheritedDefaultKeys()).resolves.toBeNull();
    mockedKeys.mockResolvedValue({ client_id: "id", client_secret: "" });
    await expect(getInheritedDefaultKeys()).resolves.toBeNull();
  });

  it("wraps the repository for count and options", async () => {
    repo.findAllOptions.mockResolvedValue([{ id: "a", displayName: "A" }]);
    await expect(getOutlookAppRegistrationCount()).resolves.toBe(1);
    await expect(listOutlookAppRegistrationOptions()).resolves.toEqual([{ id: "a", displayName: "A" }]);
  });
});

describe("outlookAppRegistration module load", () => {
  it("does not read the prisma default export while being imported", async () => {
    vi.resetModules();
    vi.doMock("@calcom/prisma", () => ({}));
    await expect(import("../outlookAppRegistration")).resolves.toBeDefined();
    vi.doUnmock("@calcom/prisma");
  });
});
