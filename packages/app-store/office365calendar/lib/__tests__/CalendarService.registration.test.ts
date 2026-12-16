import type { CredentialForCalendarServiceWithTenantId } from "@calcom/types/Credential";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import BuildCalendarService from "../CalendarService";
import { getOutlookAppKeysForCredential } from "../outlookAppRegistration";

type FetchNewTokenObject = (args: { refreshToken: string | null }) => Promise<Response>;

const { oauthOptions } = vi.hoisted(() => ({
  oauthOptions: { fetchNewTokenObject: undefined as unknown },
}));

vi.mock("../../../_utils/oauth/OAuthManager", () => ({
  OAuthManager: vi.fn().mockImplementation(function (options: { fetchNewTokenObject: unknown }) {
    oauthOptions.fetchNewTokenObject = options.fetchNewTokenObject;
    return { requestRaw: vi.fn() };
  }),
}));
vi.mock("../../../_utils/oauth/oAuthManagerHelper", () => ({
  oAuthManagerHelper: { credentialSyncVariables: {} },
}));
vi.mock("../outlookAppRegistration", () => ({
  getOutlookAppKeysForCredential: vi.fn(),
  getOutlookAuthorityUrl: (tenant: string, endpoint: string) =>
    `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/${endpoint}`,
}));
vi.mock("@calcom/features/webhooks/lib/triggerDelegationCredentialErrorWebhook", () => ({
  triggerDelegationCredentialErrorWebhook: vi.fn(),
}));

const baseCredential: CredentialForCalendarServiceWithTenantId = {
  id: 7,
  userId: 1,
  appId: "office365-calendar",
  type: "office365_calendar",
  key: { access_token: "access_token", refresh_token: "refresh_token", expires_in: Date.now() + 86400 },
  user: { email: "user@example.com" },
  delegationCredentialId: null,
  delegatedTo: null,
  invalid: false,
  teamId: null,
  encryptedKey: null,
};

const fetchMock = vi.fn();

const refresh = async (credential: CredentialForCalendarServiceWithTenantId, refreshToken = "r") => {
  BuildCalendarService(credential);
  return (oauthOptions.fetchNewTokenObject as FetchNewTokenObject)({ refreshToken });
};

const lastRequest = () => {
  const [url, init] = fetchMock.mock.calls[0];
  return { url: url as string, body: init.body as URLSearchParams };
};

describe("Office365 calendar token refresh", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.mocked(getOutlookAppKeysForCredential).mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("refreshes against the tenant and keys of the connection's registration", async () => {
    vi.mocked(getOutlookAppKeysForCredential).mockResolvedValue({
      registrationId: "reg-x",
      clientId: "abc",
      clientSecret: "secret-x",
      tenant: "contoso.onmicrosoft.com",
    });

    await refresh(baseCredential);

    const { url, body } = lastRequest();
    expect(getOutlookAppKeysForCredential).toHaveBeenCalledWith(7);
    expect(url).toBe("https://login.microsoftonline.com/contoso.onmicrosoft.com/oauth2/v2.0/token");
    expect(body.get("client_id")).toBe("abc");
    expect(body.get("client_secret")).toBe("secret-x");
    expect(body.get("grant_type")).toBe("refresh_token");
    expect(body.get("refresh_token")).toBe("r");
  });

  test("an unlinked connection keeps the default keys and the common tenant", async () => {
    vi.mocked(getOutlookAppKeysForCredential).mockResolvedValue({
      registrationId: null,
      clientId: "default-id",
      clientSecret: "default-secret",
      tenant: "common",
    });

    await refresh(baseCredential);

    const { url, body } = lastRequest();
    expect(url).toBe("https://login.microsoftonline.com/common/oauth2/v2.0/token");
    expect(body.get("client_id")).toBe("default-id");
    expect(body.get("client_secret")).toBe("default-secret");
  });

  test("a failing registration lookup rejects the refresh without calling Microsoft", async () => {
    vi.mocked(getOutlookAppKeysForCredential).mockRejectedValue(new Error("outlook_registration_not_found"));

    await expect(refresh(baseCredential)).rejects.toThrow("outlook_registration_not_found");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("a rejected refresh for one registration leaves other connections on their own keys", async () => {
    vi.mocked(getOutlookAppKeysForCredential).mockImplementation(async (credentialId: number) =>
      credentialId === 7
        ? { registrationId: "reg-x", clientId: "abc", clientSecret: "s-x", tenant: "contoso.onmicrosoft.com" }
        : {
            registrationId: "reg-y",
            clientId: "def",
            clientSecret: "s-y",
            tenant: "fabrikam.onmicrosoft.com",
          }
    );
    fetchMock.mockResolvedValueOnce(new Response('{"error":"invalid_grant"}', { status: 400 }));

    const failed = await refresh(baseCredential);
    expect(failed.status).toBe(400);

    fetchMock.mockClear();
    await refresh({ ...baseCredential, id: 8 });
    const { url, body } = lastRequest();
    expect(url).toBe("https://login.microsoftonline.com/fabrikam.onmicrosoft.com/oauth2/v2.0/token");
    expect(body.get("client_id")).toBe("def");
  });

  test("returns null without a refresh token and without a lookup", async () => {
    const result = await (async () => {
      BuildCalendarService(baseCredential);
      return (oauthOptions.fetchNewTokenObject as (a: { refreshToken: string | null }) => Promise<unknown>)({
        refreshToken: null,
      });
    })();

    expect(result).toBeNull();
    expect(getOutlookAppKeysForCredential).not.toHaveBeenCalled();
  });

  test("a delegated credential uses its service account key and never the resolver", async () => {
    const delegated = {
      ...baseCredential,
      delegatedTo: {
        serviceAccountKey: { client_id: "svc-id", private_key: "svc-secret", tenant_id: "tenant-guid" },
      },
    } as unknown as CredentialForCalendarServiceWithTenantId;

    await refresh(delegated, "");

    const { url, body } = lastRequest();
    expect(url).toBe("https://login.microsoftonline.com/tenant-guid/oauth2/v2.0/token");
    expect(body.get("client_id")).toBe("svc-id");
    expect(body.get("client_secret")).toBe("svc-secret");
    expect(body.get("grant_type")).toBe("client_credentials");
    expect(getOutlookAppKeysForCredential).not.toHaveBeenCalled();
  });
});
