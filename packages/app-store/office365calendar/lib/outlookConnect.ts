import { createHmac, timingSafeEqual } from "node:crypto";
import process from "node:process";
import { WEBAPP_URL } from "@calcom/lib/constants";
import { ErrorWithCode } from "@calcom/lib/errors";
import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { encodeOAuthState } from "../../_utils/oauth/encodeOAuthState";
import type { IntegrationOAuthCallbackState } from "../../types";
import {
  getOutlookAppKeysByRegistrationId,
  getOutlookAppRegistrationCount,
  listOutlookAppRegistrationOptions,
  type OutlookAppKeys,
} from "./outlookAppRegistration";

export const OUTLOOK_CONNECT_STATE_COOKIE = "calcom-outlook-connect-state";
export const OUTLOOK_PICKER_PATH = "/apps/office365-calendar/setup";

const COOKIE_MAX_AGE_SECONDS = 600;
// Keeps this signature from ever validating as the parent's own `nonce:userId` state HMAC.
const SIGNATURE_DOMAIN = "office365-calendar-registration";

const signedFieldsSchema = z
  .object({ outlookRegistrationId: z.string(), outlookRegistrationSig: z.string() })
  .partial();

const computeSignature = (nonce: string, userId: number, registrationId: string) => {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw ErrorWithCode.Factory.InternalServerError("outlook_registration_invalid");
  return createHmac("sha256", secret)
    .update(`${SIGNATURE_DOMAIN}:${nonce}:${userId}:${registrationId}`)
    .digest("hex");
};

export const signRegistrationIntoState = (
  encodedState: string | undefined,
  userId: number,
  registrationId: string
): string => {
  let parsed: IntegrationOAuthCallbackState | undefined;
  try {
    parsed = encodedState ? JSON.parse(encodedState) : undefined;
  } catch {
    parsed = undefined;
  }
  if (!parsed?.nonce) throw ErrorWithCode.Factory.BadRequest("outlook_registration_invalid");
  return JSON.stringify({
    ...parsed,
    outlookRegistrationId: registrationId,
    outlookRegistrationSig: computeSignature(parsed.nonce, userId, registrationId),
  });
};

type SignedRegistration = { present: false } | { present: true; registrationId: string | null };

export const readSignedRegistration = (
  rawStateParam: unknown,
  decodedState: IntegrationOAuthCallbackState | undefined,
  userId: number | undefined
): SignedRegistration => {
  if (typeof rawStateParam !== "string") return { present: false };
  let fields: z.infer<typeof signedFieldsSchema>;
  try {
    const result = signedFieldsSchema.safeParse(JSON.parse(rawStateParam));
    if (!result.success) return { present: true, registrationId: null };
    fields = result.data;
  } catch {
    return { present: false };
  }
  const { outlookRegistrationId, outlookRegistrationSig } = fields;
  if (outlookRegistrationId === undefined && outlookRegistrationSig === undefined) {
    return { present: false };
  }
  if (
    !outlookRegistrationId ||
    !outlookRegistrationSig ||
    !decodedState?.nonce ||
    !userId ||
    !process.env.NEXTAUTH_SECRET
  ) {
    return { present: true, registrationId: null };
  }
  const expected = Buffer.from(computeSignature(decodedState.nonce, userId, outlookRegistrationId), "hex");
  const actual = Buffer.from(outlookRegistrationSig, "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return { present: true, registrationId: null };
  }
  return { present: true, registrationId: outlookRegistrationId };
};

const appendCookie = (res: NextApiResponse, value: string, maxAge: number) => {
  const secure = WEBAPP_URL.startsWith("https") ? "; Secure" : "";
  const cookie = `${OUTLOOK_CONNECT_STATE_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`;
  const existing = res.getHeader("Set-Cookie");
  let current: string[] = [];
  if (Array.isArray(existing)) current = existing;
  else if (existing) current = [String(existing)];
  res.setHeader("Set-Cookie", [...current, cookie]);
};

export type PreparedOutlookAuthorize =
  | { type: "choose"; url: string }
  | { type: "authorize"; keys: OutlookAppKeys; state: string | undefined };

export const prepareOutlookAuthorize = async (
  req: NextApiRequest,
  res: NextApiResponse
): Promise<PreparedOutlookAuthorize> => {
  const requested = typeof req.query.registrationId === "string" ? req.query.registrationId : undefined;
  const options = await listOutlookAppRegistrationOptions();

  if (options.length >= 2 && !requested) {
    const pendingState = typeof req.query.state === "string" ? req.query.state : "";
    appendCookie(res, encodeURIComponent(pendingState), COOKIE_MAX_AGE_SECONDS);
    return { type: "choose", url: OUTLOOK_PICKER_PATH };
  }

  const chosenId = requested ?? (options.length === 1 ? options[0].id : null);
  const keys = await getOutlookAppKeysByRegistrationId(chosenId);

  let state = encodeOAuthState(req);
  if (keys.registrationId !== null) {
    const userId = req.session?.user?.id;
    if (!userId) throw ErrorWithCode.Factory.Unauthorized("outlook_registration_invalid");
    state = signRegistrationIntoState(state, userId, keys.registrationId);
  }
  appendCookie(res, "", 0);
  return { type: "authorize", keys, state };
};

export const resolveOutlookCallbackKeys = async (
  req: NextApiRequest,
  decodedState: IntegrationOAuthCallbackState | undefined
): Promise<{ ok: true; keys: OutlookAppKeys } | { ok: false }> => {
  const signed = readSignedRegistration(req.query.state, decodedState, req.session?.user?.id);

  if (signed.present) {
    if (signed.registrationId === null) return { ok: false };
    try {
      return { ok: true, keys: await getOutlookAppKeysByRegistrationId(signed.registrationId) };
    } catch (error) {
      if (error instanceof ErrorWithCode) return { ok: false };
      throw error;
    }
  }

  if ((await getOutlookAppRegistrationCount()) >= 2) return { ok: false };
  return { ok: true, keys: await getOutlookAppKeysByRegistrationId(null) };
};
