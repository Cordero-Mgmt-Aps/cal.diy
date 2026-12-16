import process from "node:process";
import { symmetricDecrypt, symmetricEncrypt } from "@calcom/lib/crypto";
import { ErrorWithCode } from "@calcom/lib/errors";
import prisma from "@calcom/prisma";
import { getOfficeAppKeys } from "./getOfficeAppKeys";
import { OutlookAppRegistrationRepository } from "./OutlookAppRegistrationRepository";

export const OUTLOOK_DEFAULT_REGISTRATION_ID = "default";
export const OUTLOOK_ANY_ORGANIZATION_TENANT = "common";

export type OutlookAppKeys = {
  registrationId: string | null;
  clientId: string;
  clientSecret: string;
  tenant: string;
};

// App-store cannot use the features DI containers, so the repository is built here.
// Built on first use so that importing this module never touches the prisma binding.
let repositoryInstance: OutlookAppRegistrationRepository | undefined;
const getRepository = () => {
  repositoryInstance ??= new OutlookAppRegistrationRepository(prisma);
  return repositoryInstance;
};

export const getOutlookAuthorityUrl = (tenant: string, endpoint: "authorize" | "token") =>
  `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/${endpoint}`;

const getEncryptionKey = () => {
  const key = process.env.CALENDSO_ENCRYPTION_KEY;
  if (!key) throw ErrorWithCode.Factory.InternalServerError("encryption_key_missing");
  return key;
};

export const encryptOutlookClientSecret = (plain: string) => symmetricEncrypt(plain, getEncryptionKey());

export const decryptOutlookClientSecret = (cipher: string) => symmetricDecrypt(cipher, getEncryptionKey());

export const getInheritedDefaultKeys = async (): Promise<{
  clientId: string;
  clientSecret: string;
} | null> => {
  try {
    const keys = await getOfficeAppKeys();
    const clientId = keys.client_id.trim();
    const clientSecret = keys.client_secret.trim();
    if (!clientId || !clientSecret) return null;
    return { clientId, clientSecret };
  } catch {
    return null;
  }
};

export const getOutlookAppKeysByRegistrationId = async (id: string | null): Promise<OutlookAppKeys> => {
  const registrationId = id ?? OUTLOOK_DEFAULT_REGISTRATION_ID;
  const row = await getRepository().findById(registrationId);

  if (!row) {
    if (id !== null && id !== OUTLOOK_DEFAULT_REGISTRATION_ID) {
      throw ErrorWithCode.Factory.NotFound("outlook_registration_not_found");
    }
    const keys = await getOfficeAppKeys();
    return {
      registrationId: null,
      clientId: keys.client_id,
      clientSecret: keys.client_secret,
      tenant: OUTLOOK_ANY_ORGANIZATION_TENANT,
    };
  }

  if (row.encryptedClientSecret) {
    return {
      registrationId: row.id,
      clientId: row.clientId,
      clientSecret: decryptOutlookClientSecret(row.encryptedClientSecret),
      tenant: row.tenant,
    };
  }

  // The row's clientId is only a snapshot: the secret still lives in App.keys, so the pair must
  // come from there together or a rotated App.keys client id would meet a stale one.
  const inherited = await getInheritedDefaultKeys();
  if (!inherited) throw ErrorWithCode.Factory.BadRequest("outlook_registration_secret_missing");
  return {
    registrationId: row.id,
    clientId: inherited.clientId,
    clientSecret: inherited.clientSecret,
    tenant: row.tenant,
  };
};

export const getOutlookAppKeysForCredential = async (credentialId: number): Promise<OutlookAppKeys> => {
  const registrationId = await getRepository().findRegistrationIdByCredentialId(credentialId);
  return getOutlookAppKeysByRegistrationId(registrationId);
};

export const getOutlookAppRegistrationCount = async () => (await getRepository().findAllOptions()).length;

export const listOutlookAppRegistrationOptions = () => getRepository().findAllOptions();
