import { createHmac } from "node:crypto";
import process from "node:process";
import { ErrorWithCode } from "@calcom/lib/errors";
import type { NextApiRequest, NextApiResponse } from "next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const resolver = vi.hoisted(() => ({
  getOutlookAppKeysByRegistrationId: vi.fn(),
  getOutlookAppRegistrationCount: vi.fn(),
  listOutlookAppRegistrationOptions: vi.fn(),
}));

vi.mock("../outlookAppRegistration", () => resolver);
vi.mock("@calcom/prisma", () => ({ default: {} }));

import {
  OUTLOOK_CONNECT_STATE_COOKIE,
  prepareOutlookAuthorize,
  readSignedRegistration,
  resolveOutlookCallbackKeys,
  signRegistrationIntoState,
} from "../outlookConnect";

const keysFor = (id: string | null) => ({
  registrationId: id,
  clientId: `client-${id}`,
  clientSecret: `secret-${id}`,
  tenant: id ? `tenant-${id}` : "common",
});

const makeRes = () => {
  const headers: Record<string, string | string[]> = {};
  return {
    headers,
    getHeader: (name: string) => headers[name],
    setHeader: (name: string, value: string | string[]) => {
      headers[name] = value;
    },
  } as unknown as NextApiResponse & { headers: Record<string, string[]> };
};

const baseState = { onErrorReturnTo: "/x", fromApp: true, nonce: "nonce-1" };
const makeReq = (query: Record<string, string>, userId: number | undefined = 7) =>
  ({ query, session: userId ? { user: { id: userId } } : undefined }) as unknown as NextApiRequest;

describe("outlookConnect", () => {
  const originalSecret = process.env.NEXTAUTH_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXTAUTH_SECRET = "test-secret";
    resolver.getOutlookAppKeysByRegistrationId.mockImplementation(async (id: string | null) => {
      if (id === "unknown") throw ErrorWithCode.Factory.NotFound("outlook_registration_not_found");
      return keysFor(id);
    });
  });

  afterEach(() => {
    process.env.NEXTAUTH_SECRET = originalSecret;
  });

  describe("signRegistrationIntoState / readSignedRegistration", () => {
    const signed = () => signRegistrationIntoState(JSON.stringify(baseState), 7, "reg-a");

    it("verifies for the same user and registration", () => {
      expect(readSignedRegistration(signed(), baseState, 7)).toEqual({
        present: true,
        registrationId: "reg-a",
      });
    });

    it("rejects a changed registration id", () => {
      const tampered = JSON.stringify({ ...JSON.parse(signed()), outlookRegistrationId: "reg-b" });
      expect(readSignedRegistration(tampered, baseState, 7)).toEqual({ present: true, registrationId: null });
    });

    it("rejects a different user", () => {
      expect(readSignedRegistration(signed(), baseState, 8)).toEqual({ present: true, registrationId: null });
    });

    it("rejects a different nonce", () => {
      expect(readSignedRegistration(signed(), { ...baseState, nonce: "other" }, 7)).toEqual({
        present: true,
        registrationId: null,
      });
    });

    it("rejects a signature of the wrong length or not hex", () => {
      const short = JSON.stringify({ ...JSON.parse(signed()), outlookRegistrationSig: "abcd" });
      const junk = JSON.stringify({ ...JSON.parse(signed()), outlookRegistrationSig: "zz" });
      expect(readSignedRegistration(short, baseState, 7).present).toBe(true);
      expect(readSignedRegistration(short, baseState, 7)).toMatchObject({ registrationId: null });
      expect(readSignedRegistration(junk, baseState, 7)).toMatchObject({ registrationId: null });
    });

    it("rejects an id without a signature and a signature without an id", () => {
      const parsed = JSON.parse(signed());
      expect(
        readSignedRegistration(JSON.stringify({ ...baseState, outlookRegistrationId: "reg-a" }), baseState, 7)
      ).toEqual({ present: true, registrationId: null });
      expect(
        readSignedRegistration(
          JSON.stringify({ ...baseState, outlookRegistrationSig: parsed.outlookRegistrationSig }),
          baseState,
          7
        )
      ).toEqual({ present: true, registrationId: null });
    });

    it("rejects when the decoded state or user is missing", () => {
      expect(readSignedRegistration(signed(), undefined, 7)).toEqual({ present: true, registrationId: null });
      expect(readSignedRegistration(signed(), baseState, undefined)).toEqual({
        present: true,
        registrationId: null,
      });
    });

    it("reports nothing present for an unsigned state", () => {
      expect(readSignedRegistration(JSON.stringify(baseState), baseState, 7)).toEqual({ present: false });
      expect(readSignedRegistration(undefined, baseState, 7)).toEqual({ present: false });
    });

    it("refuses to sign a state without a nonce", () => {
      expect(() => signRegistrationIntoState(JSON.stringify({ fromApp: true }), 7, "reg-a")).toThrow(
        "outlook_registration_invalid"
      );
      expect(() => signRegistrationIntoState(undefined, 7, "reg-a")).toThrow("outlook_registration_invalid");
    });

    it("does not reuse the parent's nonce hash as a signature", () => {
      const parentHash = createHmac("sha256", "test-secret").update("nonce-1:7").digest("hex");
      const forged = JSON.stringify({
        ...baseState,
        outlookRegistrationId: "reg-a",
        outlookRegistrationSig: parentHash,
      });
      expect(readSignedRegistration(forged, baseState, 7)).toMatchObject({ registrationId: null });
    });
  });

  describe("prepareOutlookAuthorize", () => {
    it("authorizes straight away with a single registration and clears the cookie", async () => {
      resolver.listOutlookAppRegistrationOptions.mockResolvedValue([
        { id: "default", displayName: "Default" },
      ]);
      resolver.getOutlookAppKeysByRegistrationId.mockResolvedValue(keysFor(null));
      const res = makeRes();
      const result = await prepareOutlookAuthorize(makeReq({ state: JSON.stringify(baseState) }), res);

      expect(result).toMatchObject({
        type: "authorize",
        keys: { clientId: "client-null", tenant: "common" },
      });
      expect(resolver.getOutlookAppKeysByRegistrationId).toHaveBeenCalledWith("default");
      expect(String(res.headers["Set-Cookie"])).toContain("Max-Age=0");
    });

    it("returns choose and sets a short-lived httpOnly cookie with two or more registrations", async () => {
      resolver.listOutlookAppRegistrationOptions.mockResolvedValue([
        { id: "a", displayName: "A" },
        { id: "b", displayName: "B" },
      ]);
      const res = makeRes();
      const state = JSON.stringify(baseState);
      const result = await prepareOutlookAuthorize(makeReq({ state }), res);

      expect(result).toEqual({ type: "choose", url: "/apps/office365-calendar/setup" });
      const cookie = (res.headers["Set-Cookie"] as string[])[0];
      expect(cookie).toContain(`${OUTLOOK_CONNECT_STATE_COOKIE}=${encodeURIComponent(state)}`);
      expect(cookie).toContain("Max-Age=600");
      expect(cookie).toContain("HttpOnly");
      expect(cookie).toContain("SameSite=Lax");
      expect(cookie).toContain("Path=/");
    });

    it("uses the explicit registration keys and signs the id into the state", async () => {
      resolver.listOutlookAppRegistrationOptions.mockResolvedValue([
        { id: "a", displayName: "A" },
        { id: "b", displayName: "B" },
      ]);
      const result = await prepareOutlookAuthorize(
        makeReq({ state: JSON.stringify(baseState), registrationId: "b" }),
        makeRes()
      );

      expect(result.type).toBe("authorize");
      if (result.type !== "authorize") return;
      expect(result.keys).toMatchObject({ clientId: "client-b", tenant: "tenant-b" });
      const signedState = JSON.parse(result.state ?? "{}");
      expect(signedState.outlookRegistrationId).toBe("b");
      expect(readSignedRegistration(result.state, signedState, 7)).toEqual({
        present: true,
        registrationId: "b",
      });
    });

    it("propagates a not found error for an unknown registration", async () => {
      resolver.listOutlookAppRegistrationOptions.mockResolvedValue([
        { id: "a", displayName: "A" },
        { id: "b", displayName: "B" },
      ]);
      await expect(
        prepareOutlookAuthorize(
          makeReq({ state: JSON.stringify(baseState), registrationId: "unknown" }),
          makeRes()
        )
      ).rejects.toThrow("outlook_registration_not_found");
    });
  });

  describe("resolveOutlookCallbackKeys", () => {
    const signedState = (id: string) => signRegistrationIntoState(JSON.stringify(baseState), 7, id);

    it("returns the keys of a validly signed registration", async () => {
      const result = await resolveOutlookCallbackKeys(makeReq({ state: signedState("a") }), baseState);
      expect(result).toEqual({ ok: true, keys: keysFor("a") });
    });

    it("refuses a signed registration whose row no longer exists", async () => {
      const result = await resolveOutlookCallbackKeys(makeReq({ state: signedState("unknown") }), baseState);
      expect(result).toEqual({ ok: false });
    });

    it("refuses a tampered registration id", async () => {
      const tampered = JSON.stringify({ ...JSON.parse(signedState("a")), outlookRegistrationId: "b" });
      expect(await resolveOutlookCallbackKeys(makeReq({ state: tampered }), baseState)).toEqual({
        ok: false,
      });
      expect(resolver.getOutlookAppKeysByRegistrationId).not.toHaveBeenCalled();
    });

    it("refuses an unsigned state when two or more registrations exist", async () => {
      resolver.getOutlookAppRegistrationCount.mockResolvedValue(2);
      const result = await resolveOutlookCallbackKeys(
        makeReq({ state: JSON.stringify(baseState) }),
        baseState
      );
      expect(result).toEqual({ ok: false });
    });

    it("falls back to the default keys when unsigned and fewer than two exist", async () => {
      resolver.getOutlookAppRegistrationCount.mockResolvedValue(1);
      const result = await resolveOutlookCallbackKeys(
        makeReq({ state: JSON.stringify(baseState) }),
        baseState
      );
      expect(result).toEqual({ ok: true, keys: keysFor(null) });
      expect(resolver.getOutlookAppKeysByRegistrationId).toHaveBeenCalledWith(null);
    });
  });
});
