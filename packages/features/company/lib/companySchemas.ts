import { z } from "zod";

export const normalizeCompanySlug = (slug: string): string => slug.trim().toLowerCase().replace(/\s+/g, "-");

export const companySlugSchema = z.preprocess(
  (value) => (typeof value === "string" ? normalizeCompanySlug(value) : value),
  z.string().regex(/^[a-z0-9-]{1,64}$/, "company_slug_invalid")
);

export const companyNameSchema = z
  .string()
  .trim()
  .min(1, "company_name_invalid")
  .max(100, "company_name_invalid");

export const hexColorSchema = z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "company_color_invalid");

export const createCompanyInputSchema = z.object({
  name: companyNameSchema,
  slug: companySlugSchema,
});

export const updateCompanyInputSchema = z.object({
  name: companyNameSchema.optional(),
  slug: companySlugSchema.optional(),
  logo: z.string().nullable().optional(),
  brandColor: hexColorSchema.nullable().optional(),
  darkBrandColor: hexColorSchema.nullable().optional(),
});

export type CreateCompanyInput = z.infer<typeof createCompanyInputSchema>;
export type UpdateCompanyInput = z.infer<typeof updateCompanyInputSchema>;
