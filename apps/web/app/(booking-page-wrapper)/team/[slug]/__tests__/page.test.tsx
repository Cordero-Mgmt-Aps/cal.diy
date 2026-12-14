import { beforeEach, describe, expect, it, vi } from "vitest";

const { getPublicPage, getPublicEvents, notFound } = vi.hoisted(() => ({
  getPublicPage: vi.fn(),
  getPublicEvents: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("@calcom/features/company/di/CompanyService.container", () => ({
  getCompanyService: () => ({ getPublicPage }),
}));
vi.mock("@calcom/features/company/di/CompanyEventTypeService.container", () => ({
  getCompanyEventTypeService: () => ({ getPublicEvents }),
}));
vi.mock("next/navigation", () => ({ notFound }));
vi.mock("react", async () => ({
  ...(await vi.importActual<typeof import("react")>("react")),
  cache: <T,>(fn: T) => fn,
}));
vi.mock("app/_utils", () => ({
  _generateMetadata: vi.fn(async (getTitle: (t: unknown) => string) => ({ title: getTitle(vi.fn()) })),
}));
vi.mock("../../../../../modules/company/views/company-public-view", () => ({ default: () => null }));

import Page, { generateMetadata } from "../page";

const company = {
  name: "Acme",
  slug: "acme",
  logoUrl: null,
  brandColor: null,
  darkBrandColor: null,
  members: [],
};

describe("/team/[slug] page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPublicEvents.mockResolvedValue([]);
  });

  it("calls notFound for an unknown slug", async () => {
    getPublicPage.mockResolvedValue(null);

    await expect(Page({ params: Promise.resolve({ slug: "nope" }) })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });

  it("passes only the DTOs to the view", async () => {
    const events = [{ slug: "intro", title: "Intro", length: 30, descriptionHtml: null }];
    getPublicPage.mockResolvedValue(company);
    getPublicEvents.mockResolvedValue(events);

    const element = await Page({ params: Promise.resolve({ slug: "acme" }) });

    expect(element.props).toEqual({ company, events });
  });

  it("decodes the slug before the lookup", async () => {
    getPublicPage.mockResolvedValue(null);

    await generateMetadata({ params: Promise.resolve({ slug: "a%20b" }) });

    expect(getPublicPage).toHaveBeenCalledWith("a b");
  });

  it("returns empty metadata for an unknown slug and noindex for a known one", async () => {
    getPublicPage.mockResolvedValueOnce(null);
    expect(await generateMetadata({ params: Promise.resolve({ slug: "nope" }) })).toEqual({});

    getPublicPage.mockResolvedValueOnce(company);
    const metadata = await generateMetadata({ params: Promise.resolve({ slug: "acme" }) });
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
