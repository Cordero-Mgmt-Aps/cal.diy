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
  owner: null,
  team: null,
  subsetOfUsers: [
    { username: "alice", name: "Alice", profile: { organization: null } },
    { username: "bob", name: "Bob", profile: { organization: null } },
  ],
  subsetOfHosts: [
    { user: { id: 1, profile: { organization: null } } },
    { user: { id: 2, profile: { organization: null } } },
  ],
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

    expect(element.props.eventData.subsetOfUsers).toEqual([
      { username: "alice", name: "Alice", profile: { organization: null } },
    ]);
    expect(
      element.props.eventData.subsetOfHosts.map((host: { user: { id: number } }) => host.user.id)
    ).toEqual([1]);
    expect(element.props.isTeamEvent).toBe(true);
    expect(element.props.user).toBe("acme");
    expect(element.props.slug).toBe("intro");
  });

  it("sends no private host data to the client", async () => {
    getBookingPage.mockResolvedValue({
      companySlug: "acme",
      eventSlug: "intro",
      eligibleHosts: [{ userId: 1, username: "alice" }],
    });
    const hostUser = {
      id: 1,
      name: "Alice",
      username: "alice",
      avatarUrl: null,
      weekStart: "Monday",
      brandColor: "#111111",
      darkBrandColor: "#222222",
      theme: "dark",
      defaultScheduleId: 7,
      nonProfileUsername: "alice",
      email: "alice-private@example.com",
      organization: { id: 9, name: "Acme", slug: "acme" },
      metadata: {
        emailChangeWaitingForVerification: "pending-secret@example.com",
        stripeCustomerId: "cus_secret_123",
        defaultConferencingApp: { appLink: "https://secret-meet.example.com/room" },
      },
      profile: {
        id: 5,
        upId: "5",
        username: "alice",
        organizationId: 9,
        organization: { id: 9, name: "Acme", slug: "acme", metadata: { stripeCustomerId: "cus_org_secret" } },
      },
    };
    getPublicEvent.mockResolvedValue({
      ...eventData,
      owner: hostUser,
      team: { name: "Acme", slug: "acme", metadata: { subscriptionId: "sub_secret_456" } },
      subsetOfUsers: [{ username: "alice", name: "Alice", profile: hostUser.profile }],
      subsetOfHosts: [{ user: hostUser }, { user: { ...hostUser, id: 2, username: "bob" } }],
    });

    const element = await Page({ params, searchParams });
    const serialized = JSON.stringify(element.props);

    for (const secret of [
      "pending-secret@example.com",
      "cus_secret_123",
      "secret-meet.example.com",
      "cus_org_secret",
      "sub_secret_456",
      "alice-private@example.com",
      "emailChangeWaitingForVerification",
    ]) {
      expect(serialized).not.toContain(secret);
    }
    expect(element.props.eventData.subsetOfHosts).toHaveLength(1);
    expect(element.props.eventData.subsetOfHosts[0].user).toMatchObject({
      id: 1,
      name: "Alice",
      username: "alice",
      metadata: null,
    });
    expect(element.props.eventData.subsetOfHosts[0].user.email).toBeUndefined();
    expect(element.props.eventData.team.name).toBe("Acme");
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
