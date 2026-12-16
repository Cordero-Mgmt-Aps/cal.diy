import process from "node:process";
import type { NextApiRequest, NextApiResponse } from "next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  credentialCreate: vi.fn(),
  credentialDelete: vi.fn(),
  selectedCalendarCreate: vi.fn(),
  getOutlookAppKeysByRegistrationId: vi.fn(),
  getOutlookAppRegistrationCount: vi.fn(),
  listOutlookAppRegistrationOptions: vi.fn(),
}));

vi.mock("@calcom/prisma", () => ({
  default: {
    credential: { create: mocks.credentialCreate, delete: mocks.credentialDelete },
    selectedCalendar: { create: mocks.selectedCalendarCreate },
  },
}));
vi.mock("@calcom/prisma/client", () => ({
  Prisma: { PrismaClientKnownRequestError: class extends Error {} },
}));
vi.mock("@calcom/lib/connectedCalendar", () => ({ renewSelectedCalendarCredentialId: vi.fn() }));
vi.mock("../../lib/outlookAppRegistration", () => ({
  getOutlookAuthorityUrl: (tenant: string, endpoint: string) =>
    `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/${endpoint}`,
  getOutlookAppKeysByRegistrationId: mocks.getOutlookAppKeysByRegistrationId,
  getOutlookAppRegistrationCount: mocks.getOutlookAppRegistrationCount,
  listOutlookAppRegistrationOptions: mocks.listOutlookAppRegistrationOptions,
}));

import { createHmac } from "node:crypto";
import { signRegistrationIntoState } from "../../lib/outlookConnect";
import handler from "../callback";

const USER_ID = 7;
const nonce = "nonce-1";
const secret = "test-secret";
const baseState = {
  onErrorReturnTo: "https://evil.example/",
  fromApp: true,
  nonce,
  nonceHash: createHmac("sha256", secret).update(`${nonce}:${USER_ID}`).digest("hex"),
};

const keysFor = (id: string | null) => ({
  registrationId: id,
  clientId: `client-${id}`,
  clientSecret: `secret-${id}`,
  tenant: id ? `tenant-${id}` : "common",
});

const makeRes = () => {
  const res = { redirect: vi.fn(), status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
};
const makeReq = (state: string) =>
  ({ query: { code: "auth-code", state }, session: { user: { id: USER_ID } } }) as unknown as NextApiRequest;

const jsonResponse = (body: unknown) => ({
  ok: true,
  status: 200,
  statusText: "OK",
  url: "",
  headers: { get: () => null },
  json: async () => body,
  text: async () => JSON.stringify(body),
});

describe("office365 calendar callback", () => {
  const originalSecret = process.env.NEXTAUTH_SECRET;
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXTAUTH_SECRET = secret;
    vi.stubGlobal("fetch", fetchMock);
    mocks.getOutlookAppKeysByRegistrationId.mockImplementation(async (id: string | null) => {
      if (id === "unknown") {
        const { ErrorWithCode } = await import("@calcom/lib/errors");
        throw ErrorWithCode.Factory.NotFound("outlook_registration_not_found");
      }
      return keysFor(id);
    });
    mocks.getOutlookAppRegistrationCount.mockResolvedValue(1);
    mocks.credentialCreate.mockResolvedValue({ id: 99 });
    mocks.selectedCalendarCreate.mockResolvedValue({});
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes("/oauth2/v2.0/token"))
        return jsonResponse({ access_token: "at", refresh_token: "rt", expires_in: 3600 });
      if (url.endsWith("/me")) return jsonResponse({ mail: "a@b.c" });
      return jsonResponse({ value: [{ id: "cal-1", isDefaultCalendar: true }] });
    });
  });

  afterEach(() => {
    process.env.NEXTAUTH_SECRET = originalSecret;
    vi.unstubAllGlobals();
  });

  const signed = (id: string) => signRegistrationIntoState(JSON.stringify(baseState), USER_ID, id);
  const expectRefused = (res: ReturnType<typeof makeRes>) => {
    expect(res.redirect).toHaveBeenCalledWith("/apps/installed/calendar?error=outlook_registration_invalid");
    expect(mocks.credentialCreate).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  };

  it("refuses a wrong signature", async () => {
    const tampered = JSON.stringify({ ...JSON.parse(signed("a")), outlookRegistrationSig: "00".repeat(32) });
    const res = makeRes();
    await handler(makeReq(tampered), res as unknown as NextApiResponse);
    expectRefused(res);
  });

  it("refuses a changed registration id", async () => {
    const tampered = JSON.stringify({ ...JSON.parse(signed("a")), outlookRegistrationId: "b" });
    const res = makeRes();
    await handler(makeReq(tampered), res as unknown as NextApiResponse);
    expectRefused(res);
  });

  it("refuses an unsigned state when two or more registrations exist", async () => {
    mocks.getOutlookAppRegistrationCount.mockResolvedValue(2);
    const res = makeRes();
    await handler(makeReq(JSON.stringify(baseState)), res as unknown as NextApiResponse);
    expectRefused(res);
  });

  it("refuses a signed registration that does not exist", async () => {
    const res = makeRes();
    await handler(makeReq(signed("unknown")), res as unknown as NextApiResponse);
    expectRefused(res);
  });

  it("exchanges the code against the chosen tenant and stores the registration on the credential", async () => {
    const res = makeRes();
    await handler(makeReq(signed("a")), res as unknown as NextApiResponse);

    const [tokenUrl, init] = fetchMock.mock.calls[0];
    expect(tokenUrl).toBe("https://login.microsoftonline.com/tenant-a/oauth2/v2.0/token");
    expect(init.body).toContain("client_id=client-a");
    expect(init.body).toContain("client_secret=secret-a");
    expect(mocks.credentialCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        appId: "office365-calendar",
        userId: USER_ID,
        outlookAppRegistrationId: "a",
      }),
    });
  });

  it("keeps the flow unchanged with a single unsigned registration", async () => {
    const res = makeRes();
    await handler(makeReq(JSON.stringify(baseState)), res as unknown as NextApiResponse);

    expect(fetchMock.mock.calls[0][0]).toBe("https://login.microsoftonline.com/common/oauth2/v2.0/token");
    expect(mocks.credentialCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ outlookAppRegistrationId: null }),
    });
  });

  it("deletes the new credential and reports account_already_linked on a duplicate account", async () => {
    const { Prisma } = await import("@calcom/prisma/client");
    const duplicate = Object.assign(new Prisma.PrismaClientKnownRequestError("dup"), { code: "P2002" });
    mocks.selectedCalendarCreate.mockRejectedValue(duplicate);
    const res = makeRes();
    await handler(makeReq(signed("a")), res as unknown as NextApiResponse);

    expect(mocks.credentialDelete).toHaveBeenCalledWith({ where: { id: 99 } });
    expect(res.redirect).toHaveBeenCalledWith(expect.stringContaining("error=account_already_linked"));
  });
});
