import { describe, expect, it } from "vitest";
import {
  companyNameSchema,
  companySlugSchema,
  createCompanyInputSchema,
  hexColorSchema,
  MAX_LOGO_DATA_URL_LENGTH,
  updateCompanyInputSchema,
} from "./companySchemas";

describe("companySlugSchema", () => {
  it("lowercases and replaces spaces with hyphens", () => {
    expect(companySlugSchema.parse("My Team")).toBe("my-team");
    expect(companySlugSchema.parse("ABC-1")).toBe("abc-1");
  });

  it.each([["a_b"], [""], ["a".repeat(65)], ["   "], ["ñandú"]])("rejects %j", (value) => {
    const result = companySlugSchema.safeParse(value);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].message).toBe("company_slug_invalid");
  });

  it("accepts 64 characters", () => {
    expect(companySlugSchema.safeParse("a".repeat(64)).success).toBe(true);
  });

  it("rejects non-string values", () => {
    expect(companySlugSchema.safeParse(12).success).toBe(false);
  });
});

describe("companyNameSchema", () => {
  it("trims and accepts 1 to 100 characters", () => {
    expect(companyNameSchema.parse("  Acme  ")).toBe("Acme");
    expect(companyNameSchema.safeParse("a".repeat(100)).success).toBe(true);
  });

  it("rejects empty and over-long names with the i18n key", () => {
    for (const value of ["", "   ", "a".repeat(101)]) {
      const result = companyNameSchema.safeParse(value);
      expect(result.success).toBe(false);
      if (!result.success) expect(result.error.issues[0].message).toBe("company_name_invalid");
    }
  });
});

describe("hexColorSchema", () => {
  it.each([["#abc"], ["#A1B2C3"]])("accepts %s", (value) => {
    expect(hexColorSchema.safeParse(value).success).toBe(true);
  });

  it.each([["red"], ["#abcd"], ["abc"], ["#ggg"]])("rejects %s", (value) => {
    const result = hexColorSchema.safeParse(value);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].message).toBe("company_color_invalid");
  });
});

describe("createCompanyInputSchema", () => {
  it("normalizes the slug", () => {
    expect(createCompanyInputSchema.parse({ name: "Acme", slug: "Acme Corp" })).toEqual({
      name: "Acme",
      slug: "acme-corp",
    });
  });

  it("requires name and slug", () => {
    expect(createCompanyInputSchema.safeParse({ name: "Acme" }).success).toBe(false);
    expect(createCompanyInputSchema.safeParse({ slug: "acme" }).success).toBe(false);
  });
});

describe("updateCompanyInputSchema", () => {
  it("accepts an empty object", () => {
    expect(updateCompanyInputSchema.parse({})).toEqual({});
  });

  it("accepts null to clear logo and colors", () => {
    expect(updateCompanyInputSchema.parse({ logo: null, brandColor: null, darkBrandColor: null })).toEqual({
      logo: null,
      brandColor: null,
      darkBrandColor: null,
    });
  });

  it("rejects an invalid color", () => {
    expect(updateCompanyInputSchema.safeParse({ brandColor: "red" }).success).toBe(false);
  });

  it("rejects an oversized logo", () => {
    const result = updateCompanyInputSchema.safeParse({ logo: "a".repeat(MAX_LOGO_DATA_URL_LENGTH + 1) });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe("company_logo_invalid");
  });
});
