import { describe, expect, it } from "vitest";
import {
  filterCompanyEventLocationOptions,
  filterCompanyEventTabs,
  filterOutPaymentApps,
} from "./companyEventEditor";

describe("filterCompanyEventTabs", () => {
  it("removes the assignment, instant and webhooks tabs", () => {
    const names = [
      "setup",
      "availability",
      "team",
      "limits",
      "advanced",
      "instant",
      "recurring",
      "apps",
      "webhooks",
    ];
    const tabs = names.map((name) => ({ name, href: `/event-types/1?tabName=${name}` }));
    expect(filterCompanyEventTabs(tabs).map((tab) => tab.name)).toEqual([
      "setup",
      "availability",
      "limits",
      "advanced",
      "recurring",
      "apps",
    ]);
  });
});

describe("filterCompanyEventLocationOptions", () => {
  const option = (value: string) => ({ label: value, value });

  it("keeps only the whitelisted location types", () => {
    const result = filterCompanyEventLocationOptions([
      { label: "Conferencing", options: [option("integrations:daily"), option("integrations:google:meet")] },
      { label: "In person", options: [option("inPerson")] },
      {
        label: "Other",
        options: [option("link"), option("userPhone"), option("phone"), option("somewhere")],
      },
    ]);
    expect(result.map((group) => group.options.map((o) => o.value))).toEqual([
      ["inPerson"],
      ["link", "userPhone", "phone"],
    ]);
  });

  it("drops groups left empty", () => {
    const result = filterCompanyEventLocationOptions([
      { label: "Conferencing", options: [option("integrations:daily")] },
    ]);
    expect(result).toEqual([]);
  });
});

describe("filterOutPaymentApps", () => {
  it("removes apps in the payment category", () => {
    const apps = [
      { slug: "stripe", categories: ["payment"] },
      { slug: "zoom", categories: ["conferencing"] },
      { slug: "none", categories: null },
    ];
    expect(filterOutPaymentApps(apps).map((app) => app.slug)).toEqual(["zoom", "none"]);
  });
});
