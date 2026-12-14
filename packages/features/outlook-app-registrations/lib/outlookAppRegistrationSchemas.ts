import { z } from "zod";

const GUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DOMAIN_REGEX = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export const outlookDisplayNameSchema = z
  .string()
  .trim()
  .min(1, "outlook_registration_name_required")
  .max(100, "outlook_registration_name_required");

export const outlookClientIdSchema = z
  .string()
  .trim()
  .regex(GUID_REGEX, "outlook_registration_client_id_invalid");

export const outlookClientSecretSchema = z
  .string()
  .min(1, "outlook_registration_client_secret_required")
  .max(512, "outlook_registration_client_secret_required");

export const outlookTenantSchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine((value) => value === "common" || GUID_REGEX.test(value) || DOMAIN_REGEX.test(value), {
    message: "outlook_registration_tenant_invalid",
  });

export const createOutlookAppRegistrationInputSchema = z.object({
  displayName: outlookDisplayNameSchema,
  clientId: outlookClientIdSchema,
  clientSecret: outlookClientSecretSchema,
  tenant: outlookTenantSchema,
});

// An empty secret means "keep the stored one".
export const updateOutlookAppRegistrationInputSchema = z.object({
  id: z.string().min(1),
  displayName: outlookDisplayNameSchema,
  clientSecret: z.string().max(512, "outlook_registration_client_secret_required").optional(),
});

export const outlookAppRegistrationIdInputSchema = z.object({
  id: z.string().min(1),
});

export type CreateOutlookAppRegistrationInput = z.infer<typeof createOutlookAppRegistrationInputSchema>;
export type UpdateOutlookAppRegistrationInput = z.infer<typeof updateOutlookAppRegistrationInputSchema>;
export type OutlookAppRegistrationIdInput = z.infer<typeof outlookAppRegistrationIdInputSchema>;
