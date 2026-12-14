import { beforeEach, describe, expect, it, vi } from "vitest";

const { getBookingPage, getPublicEvent, notFound } = vi.hoisted(() => ({
  getBookingPage: vi.fn(),
  getPublicEvent: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("@calcom/features/company/di/CompanyEventTypeService.container", () => ({
  getCompanyEventTypeService: () => ({ getBookingPage }),
}));
vi.mock("@calcom/features/eventtypes/repositories/EventRepository", () => ({
  EventRepository: { getPublicEvent },
}));
vi.mock("@calcom/features/auth/lib/getServerSession", () => ({
  getServerSession: vi.fn(async () => null),
}));
vi.mock("@calcom/features/bookings/lib/get-booking", () => ({
  getBookingForReschedule: vi.fn(async () => null),
  getMultipleDurationValue: vi.fn((_config: unknown, _query: unknown, length: number) => length),
}));
vi.mock("@calcom/features/profile/lib/hideBranding", () => ({
  getHideBranding: vi.fn(async () => false),
}));
vi.mock("@lib/buildLegacyCtx", () => ({ buildLegacyRequest: vi.fn(() => ({})) }));
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
  cookies: vi.fn(async () => ({ getAll: () => [] })),
}));
vi.mock("next/navigation", () => ({ notFound }));
vi.mock("react", async () => ({
  ...(await vi.importActual<typeof import("react")>("react")),
  cache: <T,>(fn: T) => fn,
}));
vi.mock("app/_utils", () => ({
  _generateMetadata: vi.fn(async (getTitle: (t: unknown) => string) => ({ title: getTitle(vi.fn()) })),
}));
vi.mock("../../../../../../modules/company/views/company-event-booking-view", () => ({
  default: () => null,
}));

import Page, { generateMetadata } from "../page";

const params = Promise.resolve({ slug: "acme", type: "intro" });
const searchParams = Promise.resolve({});

const eventData = {
  title: "Intro",
  length: 30,
  teamId: 1,
  metadata: {},
  entity: { name: "Acme" },
  profile: { name: "Acme" },
  subsetOfUsers: [
    { username: "alice", name: "Alice" },
    { username: "bob", name: "Bob" },
  ],
  subsetOfHosts: [{ user: { id: 1 } }, { user: { id: 2 } }],
};

describe("/team/[slug]/[type] page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls notFound when there is no booking page", async () => {
    getBookingPage.mockResolvedValue(null);

    await expect(Page({ params, searchParams })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(getPublicEvent).not.toHaveBeenCalled();
  });

  it("calls notFound when the public event is missing", async () => {
    getBookingPage.mockResolvedValue({
      companySlug: "acme",
      eventSlug: "intro",
      eligibleHosts: [{ userId: 1, username: "alice" }],
    });
    getPublicEvent.mockResolvedValue(null);

    await expect(Page({ params, searchParams })).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("removes hosts that are not eligible before reaching the client", async () => {
    getBookingPage.mockResolvedValue({
      companySlug: "acme",
      eventSlug: "intro",
      eligibleHosts: [{ userId: 1, username: "alice" }],
    });
    getPublicEvent.mockResolvedValue(eventData);

    const element = await Page({ params, searchParams });

    expect(element.props.eventData.subsetOfUsers).toEqual([{ username: "alice", name: "Alice" }]);
    expect(element.props.eventData.subsetOfHosts).toEqual([{ user: { id: 1 } }]);
    expect(element.props.isTeamEvent).toBe(true);
    expect(element.props.user).toBe("acme");
    expect(element.props.slug).toBe("intro");
  });

  it("returns noindex metadata for a known event and empty metadata otherwise", async () => {
    getBookingPage.mockResolvedValueOnce(null);
    expect(await generateMetadata({ params, searchParams })).toEqual({});

    getBookingPage.mockResolvedValue({
      companySlug: "acme",
      eventSlug: "intro",
      eligibleHosts: [{ userId: 1, username: "alice" }],
    });
    getPublicEvent.mockResolvedValue(eventData);
    const metadata = await generateMetadata({ params, searchParams });
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
