import { z } from "zod";
import { companySlugSchema } from "./companySchemas";

export const COMPANY_EVENT_LOCATION_TYPES = ["inPerson", "userPhone", "phone", "link"] as const;

export const companyEventTitleSchema = z
  .string()
  .trim()
  .min(1, "company_event_title_invalid")
  .max(100, "company_event_title_invalid");

export const companyEventLengthSchema = z
  .number()
  .int("company_event_length_invalid")
  .positive("company_event_length_invalid");

export const isHttpUrl = (value: unknown): boolean => {
  if (typeof value !== "string") return false;
  try {
    const protocol = new URL(value).protocol;
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
};

export const companyEventLocationSchema = z.discriminatedUnion(
  "type",
  [
    z.object({ type: z.literal("inPerson"), address: z.string().trim().min(1).max(500) }),
    z.object({ type: z.literal("userPhone"), hostPhoneNumber: z.string().trim().min(5).max(30) }),
    z.object({ type: z.literal("phone") }),
    z.object({ type: z.literal("link"), link: z.string().trim().url().refine(isHttpUrl) }),
  ],
  { errorMap: () => ({ message: "company_event_location_invalid" }) }
);

export const createCompanyEventInputSchema = z.object({
  title: companyEventTitleSchema,
  slug: companySlugSchema,
  length: companyEventLengthSchema,
  location: companyEventLocationSchema,
});

export const setCompanyEventHostsInputSchema = z.object({
  eventTypeId: z.number().int().positive(),
  userIds: z.array(z.number().int().positive()).max(500),
});

export const companyEventIdInputSchema = z.object({
  eventTypeId: z.number().int().positive(),
});

export type CompanyEventLocationInput = z.infer<typeof companyEventLocationSchema>;
export type CreateCompanyEventInput = z.infer<typeof createCompanyEventInputSchema>;
export type SetCompanyEventHostsInput = z.infer<typeof setCompanyEventHostsInputSchema>;
export type CompanyEventIdInput = z.infer<typeof companyEventIdInputSchema>;
