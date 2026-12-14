import { describe, expect, it } from "vitest";
import { isAllowedCompanyEventLocationType, isEligibleCompanyHost } from "./companyHostEligibility";

const member = (
  overrides: { showOnCompanyPage?: boolean; locked?: boolean; username?: string | null } = {}
) => ({
  showOnCompanyPage: overrides.showOnCompanyPage ?? true,
  user: {
    locked: overrides.locked ?? false,
    username: overrides.username === undefined ? "ana" : overrides.username,
  },
});

describe("isEligibleCompanyHost", () => {
  it("accepts a visible, unlocked member with a username", () => {
    expect(isEligibleCompanyHost(member())).toBe(true);
  });

  it("rejects a member hidden from the company page", () => {
    expect(isEligibleCompanyHost(member({ showOnCompanyPage: false }))).toBe(false);
  });

  it("rejects a locked user", () => {
    expect(isEligibleCompanyHost(member({ locked: true }))).toBe(false);
  });

  it.each([null, ""])("rejects username %j", (username) => {
    expect(isEligibleCompanyHost(member({ username }))).toBe(false);
  });
});

describe("isAllowedCompanyEventLocationType", () => {
  it.each(["inPerson", "userPhone", "phone", "link"])("allows %s", (type) => {
    expect(isAllowedCompanyEventLocationType(type)).toBe(true);
  });

  it.each([
    "integrations:daily",
    "integrations:google:meet",
    "attendeeInPerson",
    "",
  ])("refuses %s", (type) => {
    expect(isAllowedCompanyEventLocationType(type)).toBe(false);
  });
});
