import { describe, expect, it } from "vitest";
import {
  companyEventLengthSchema,
  companyEventLocationSchema,
  companyEventTitleSchema,
  createCompanyEventInputSchema,
  setCompanyEventHostsInputSchema,
} from "./companyEventSchemas";

describe("companyEventLocationSchema", () => {
  it.each([
    { type: "inPerson", address: "Main street 1" },
    { type: "userPhone", hostPhoneNumber: "+4512345678" },
    { type: "phone" },
    { type: "link", link: "https://example.com/meet" },
  ])("accepts $type", (location) => {
    expect(companyEventLocationSchema.safeParse(location).success).toBe(true);
  });

  it.each([
    { type: "inPerson", address: "" },
    { type: "userPhone", hostPhoneNumber: "123" },
    { type: "link", link: "not a url" },
    { type: "link", link: "javascript:alert(1)" },
    { type: "link", link: "data:text/html,hi" },
    { type: "link" },
  ])("rejects an invalid payload %j", (location) => {
    expect(companyEventLocationSchema.safeParse(location).success).toBe(false);
  });

  it.each(["integrations:daily", "integrations:google:meet"])("rejects %s", (type) => {
    const result = companyEventLocationSchema.safeParse({ type });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].message).toBe("company_event_location_invalid");
  });
});

describe("companyEventTitleSchema", () => {
  it("trims and accepts 1 to 100 characters", () => {
    expect(companyEventTitleSchema.parse("  Intro  ")).toBe("Intro");
    expect(companyEventTitleSchema.safeParse("a".repeat(100)).success).toBe(true);
  });

  it("rejects 0 and 101 characters", () => {
    expect(companyEventTitleSchema.safeParse("   ").success).toBe(false);
    expect(companyEventTitleSchema.safeParse("a".repeat(101)).success).toBe(false);
  });
});

describe("companyEventLengthSchema", () => {
  it("accepts a positive integer", () => {
    expect(companyEventLengthSchema.safeParse(30).success).toBe(true);
  });

  it.each([0, 1.5, -5])("rejects %s", (length) => {
    expect(companyEventLengthSchema.safeParse(length).success).toBe(false);
  });
});

describe("createCompanyEventInputSchema", () => {
  it("normalizes the slug", () => {
    const parsed = createCompanyEventInputSchema.parse({
      title: "Intro",
      slug: " Intro Call ",
      length: 30,
      location: { type: "phone" },
    });
    expect(parsed.slug).toBe("intro-call");
  });
});

describe("setCompanyEventHostsInputSchema", () => {
  it("rejects more than 500 users and non-positive ids", () => {
    expect(
      setCompanyEventHostsInputSchema.safeParse({
        eventTypeId: 1,
        userIds: Array.from({ length: 501 }, (_, i) => i + 1),
      }).success
    ).toBe(false);
    expect(setCompanyEventHostsInputSchema.safeParse({ eventTypeId: 1, userIds: [0] }).success).toBe(false);
    expect(setCompanyEventHostsInputSchema.safeParse({ eventTypeId: 1, userIds: [] }).success).toBe(true);
  });
});
