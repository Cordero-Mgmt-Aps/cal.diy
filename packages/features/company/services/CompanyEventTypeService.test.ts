import type { CompanyEventTypeRepository } from "@calcom/features/company/repositories/CompanyEventTypeRepository";
import type { CompanyRepository } from "@calcom/features/company/repositories/CompanyRepository";
import type { CompanyDto } from "@calcom/lib/dto/CompanyDto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CompanyEventTypeService } from "./CompanyEventTypeService";

vi.mock("@calcom/lib/markdownToSafeHTML", () => ({
  markdownToSafeHTML: (md: string) => `<p>${md}</p>`,
}));

const company: CompanyDto = {
  id: 1,
  name: "Acme",
  slug: "acme",
  logoUrl: null,
  brandColor: null,
  darkBrandColor: null,
};

const member = (
  userId: number,
  overrides: { showOnCompanyPage?: boolean; locked?: boolean; username?: string | null; name?: string } = {}
) => ({
  membershipId: userId + 100,
  userId,
  showOnCompanyPage: overrides.showOnCompanyPage ?? true,
  user: {
    name: overrides.name ?? `User ${userId}`,
    username: overrides.username === undefined ? `user${userId}` : overrides.username,
    avatarUrl: null,
    locked: overrides.locked ?? false,
  },
});

const event = (
  id: number,
  overrides: Partial<{ slug: string; hidden: boolean; description: string | null; hostIds: number[] }> = {}
) => ({
  id,
  title: `Event ${id}`,
  slug: overrides.slug ?? `event-${id}`,
  length: 30,
  hidden: overrides.hidden ?? false,
  description: overrides.description ?? null,
  hosts: (overrides.hostIds ?? [1]).map((userId) => ({ userId })),
});

const createCompanyRepositoryMock = () => ({
  findFirst: vi.fn(),
  findMembersIncludeUserState: vi.fn(),
});

const createEventRepositoryMock = () => ({
  findManyByTeamIdIncludeHosts: vi.fn(),
  findByIdIncludeTeam: vi.fn(),
  findByTeamIdAndSlug: vi.fn(),
  findIdByTeamSlugAndSlug: vi.fn(),
  create: vi.fn(),
  deleteByIdAndTeamId: vi.fn(),
  replaceHosts: vi.fn(),
});

const rejectsWith = async (promise: Promise<unknown>, message: string) => {
  await expect(promise).rejects.toMatchObject({ message });
};

describe("CompanyEventTypeService", () => {
  let companyRepo: ReturnType<typeof createCompanyRepositoryMock>;
  let eventRepo: ReturnType<typeof createEventRepositoryMock>;
  let service: CompanyEventTypeService;

  beforeEach(() => {
    vi.clearAllMocks();
    companyRepo = createCompanyRepositoryMock();
    eventRepo = createEventRepositoryMock();
    companyRepo.findFirst.mockResolvedValue(company);
    companyRepo.findMembersIncludeUserState.mockResolvedValue([member(1), member(2)]);
    service = new CompanyEventTypeService({
      companyRepository: companyRepo as unknown as CompanyRepository,
      companyEventTypeRepository: eventRepo as unknown as CompanyEventTypeRepository,
    });
  });

  describe("listForAdmin", () => {
    it("returns null without a company", async () => {
      companyRepo.findFirst.mockResolvedValue(null);
      expect(await service.listForAdmin()).toBeNull();
    });

    it("lists only eligible hosts and members sorted by display name", async () => {
      companyRepo.findMembersIncludeUserState.mockResolvedValue([
        member(1, { name: "Zed" }),
        member(2, { name: "Ana" }),
        member(3, { locked: true }),
        member(4, { showOnCompanyPage: false }),
        member(5, { username: null }),
      ]);
      eventRepo.findManyByTeamIdIncludeHosts.mockResolvedValue([event(10, { hostIds: [1, 3, 4, 5] })]);

      const result = await service.listForAdmin();

      expect(result?.events).toEqual([
        { id: 10, title: "Event 10", slug: "event-10", length: 30, hidden: false, hostUserIds: [1] },
      ]);
      expect(result?.eligibleMembers.map((m) => m.userId)).toEqual([2, 1]);
    });
  });

  describe("isCompanyTeam", () => {
    it("is true only for the company team id", async () => {
      expect(await service.isCompanyTeam(company.id)).toBe(true);
      expect(await service.isCompanyTeam(company.id + 1)).toBe(false);
    });

    it("is false without a company", async () => {
      companyRepo.findFirst.mockResolvedValue(null);
      expect(await service.isCompanyTeam(1)).toBe(false);
    });
  });

  describe("createEvent", () => {
    const input = {
      title: "Intro",
      slug: "intro",
      length: 30,
      location: { type: "phone" as const },
    };

    it("creates the event with exactly the chosen location", async () => {
      eventRepo.findByTeamIdAndSlug.mockResolvedValue(null);
      eventRepo.create.mockResolvedValue({ id: 9, slug: "intro" });

      const result = await service.createEvent(input);

      expect(eventRepo.create).toHaveBeenCalledWith({
        teamId: 1,
        title: "Intro",
        slug: "intro",
        length: 30,
        locations: [{ type: "phone" }],
      });
      expect(result).toEqual({ id: 9, slug: "intro" });
    });

    it("refuses a duplicate slug without creating", async () => {
      eventRepo.findByTeamIdAndSlug.mockResolvedValue({ id: 3, hidden: false });
      await rejectsWith(service.createEvent(input), "company_event_slug_taken");
      expect(eventRepo.create).not.toHaveBeenCalled();
    });

    it("refuses when there is no company", async () => {
      companyRepo.findFirst.mockResolvedValue(null);
      await rejectsWith(service.createEvent(input), "company_not_found");
    });
  });

  describe("setHosts", () => {
    beforeEach(() => {
      eventRepo.findByIdIncludeTeam.mockResolvedValue({ id: 10, teamId: 1, team: { isCompany: true } });
    });

    it("dedupes user ids and uses membership ids", async () => {
      await service.setHosts({ eventTypeId: 10, userIds: [1, 1] });
      expect(eventRepo.replaceHosts).toHaveBeenCalledWith({
        eventTypeId: 10,
        hosts: [{ userId: 1, memberId: 101 }],
      });
    });

    it("allows zero hosts", async () => {
      await service.setHosts({ eventTypeId: 10, userIds: [] });
      expect(eventRepo.replaceHosts).toHaveBeenCalledWith({ eventTypeId: 10, hosts: [] });
    });

    it.each([
      ["hidden", member(3, { showOnCompanyPage: false })],
      ["locked", member(3, { locked: true })],
      ["username-less", member(3, { username: null })],
    ])("refuses a %s member", async (_label, ineligible) => {
      companyRepo.findMembersIncludeUserState.mockResolvedValue([member(1), ineligible]);
      await rejectsWith(
        service.setHosts({ eventTypeId: 10, userIds: [1, 3] }),
        "company_event_host_not_eligible"
      );
      expect(eventRepo.replaceHosts).not.toHaveBeenCalled();
    });

    it("refuses a user who is not a member of the company", async () => {
      await rejectsWith(
        service.setHosts({ eventTypeId: 10, userIds: [99] }),
        "company_event_host_not_eligible"
      );
    });

    it("refuses an event of another team or an unknown event", async () => {
      eventRepo.findByIdIncludeTeam.mockResolvedValueOnce({ id: 10, teamId: 2, team: { isCompany: false } });
      await rejectsWith(service.setHosts({ eventTypeId: 10, userIds: [1] }), "company_event_not_found");

      eventRepo.findByIdIncludeTeam.mockResolvedValueOnce(null);
      await rejectsWith(service.setHosts({ eventTypeId: 11, userIds: [1] }), "company_event_not_found");
    });
  });

  describe("deleteEvent", () => {
    beforeEach(() => {
      eventRepo.findByIdIncludeTeam.mockResolvedValue({ id: 10, teamId: 1, team: { isCompany: true } });
    });

    it("refuses an event of another team, a personal event or an unknown event", async () => {
      eventRepo.findByIdIncludeTeam.mockResolvedValueOnce({ id: 10, teamId: 2, team: { isCompany: false } });
      await rejectsWith(service.deleteEvent(10), "company_event_not_found");

      eventRepo.findByIdIncludeTeam.mockResolvedValueOnce({ id: 10, teamId: null, team: null });
      await rejectsWith(service.deleteEvent(10), "company_event_not_found");

      eventRepo.findByIdIncludeTeam.mockResolvedValueOnce(null);
      await rejectsWith(service.deleteEvent(11), "company_event_not_found");

      expect(eventRepo.deleteByIdAndTeamId).not.toHaveBeenCalled();
    });

    it("deletes scoped to the company", async () => {
      eventRepo.deleteByIdAndTeamId.mockResolvedValue(1);
      await service.deleteEvent(10);
      expect(eventRepo.deleteByIdAndTeamId).toHaveBeenCalledWith({ id: 10, teamId: 1 });
    });

    it("throws when nothing was deleted", async () => {
      eventRepo.deleteByIdAndTeamId.mockResolvedValue(0);
      await rejectsWith(service.deleteEvent(10), "company_event_not_found");
    });
  });

  describe("getPublicEvents", () => {
    it("returns [] for an unknown company slug", async () => {
      expect(await service.getPublicEvents("other")).toEqual([]);
      expect(eventRepo.findManyByTeamIdIncludeHosts).not.toHaveBeenCalled();
    });

    it("drops hidden events and events without an eligible host", async () => {
      companyRepo.findMembersIncludeUserState.mockResolvedValue([member(1), member(3, { locked: true })]);
      eventRepo.findManyByTeamIdIncludeHosts.mockResolvedValue([
        event(10, { description: "Hello" }),
        event(11, { hidden: true }),
        event(12, { hostIds: [3] }),
        event(13, { hostIds: [] }),
      ]);

      const result = await service.getPublicEvents("acme");

      expect(result).toEqual([
        { slug: "event-10", title: "Event 10", length: 30, descriptionHtml: "<p>Hello</p>" },
      ]);
    });
  });

  describe("getBookingPage", () => {
    it("returns eligible hosts", async () => {
      eventRepo.findManyByTeamIdIncludeHosts.mockResolvedValue([event(10, { hostIds: [1, 2] })]);
      expect(await service.getBookingPage("acme", "event-10")).toEqual({
        companySlug: "acme",
        eventSlug: "event-10",
        eligibleHosts: [
          { userId: 1, username: "user1" },
          { userId: 2, username: "user2" },
        ],
      });
    });

    it("allows a hidden event", async () => {
      eventRepo.findManyByTeamIdIncludeHosts.mockResolvedValue([event(10, { hidden: true })]);
      expect(await service.getBookingPage("acme", "event-10")).not.toBeNull();
    });

    it("returns null for an unknown company slug", async () => {
      expect(await service.getBookingPage("other", "event-10")).toBeNull();
    });

    it("returns null for an unknown event", async () => {
      eventRepo.findManyByTeamIdIncludeHosts.mockResolvedValue([event(10)]);
      expect(await service.getBookingPage("acme", "nope")).toBeNull();
    });

    it("returns null when no host is eligible", async () => {
      companyRepo.findMembersIncludeUserState.mockResolvedValue([member(1, { locked: true })]);
      eventRepo.findManyByTeamIdIncludeHosts.mockResolvedValue([event(10)]);
      expect(await service.getBookingPage("acme", "event-10")).toBeNull();
    });
  });

  describe("findEventTypeIdBySlugs", () => {
    it("returns the id or null", async () => {
      eventRepo.findIdByTeamSlugAndSlug.mockResolvedValueOnce({ id: 10 });
      expect(await service.findEventTypeIdBySlugs({ companySlug: "acme", eventSlug: "e" })).toBe(10);
      eventRepo.findIdByTeamSlugAndSlug.mockResolvedValueOnce(null);
      expect(await service.findEventTypeIdBySlugs({ companySlug: "acme", eventSlug: "x" })).toBeNull();
    });
  });

  describe("filterEligibleHosts", () => {
    const hosts = [{ user: { id: 1 } }, { user: { id: 2 } }, { user: { id: 3 } }];

    it("makes no query for a null team id", async () => {
      expect(await service.filterEligibleHosts(null, hosts)).toBe(hosts);
      expect(companyRepo.findFirst).not.toHaveBeenCalled();
    });

    it("returns hosts unchanged for a team that is not the company", async () => {
      expect(await service.filterEligibleHosts(2, hosts)).toBe(hosts);
      companyRepo.findFirst.mockResolvedValue(null);
      expect(await service.filterEligibleHosts(1, hosts)).toBe(hosts);
    });

    it("keeps only eligible hosts of the company", async () => {
      companyRepo.findMembersIncludeUserState.mockResolvedValue([member(1), member(2, { locked: true })]);
      expect(await service.filterEligibleHosts(1, hosts)).toEqual([{ user: { id: 1 } }]);
    });
  });

  describe("getEligibleMemberIdentities", () => {
    it("returns null without loading members for a team that is not the company", async () => {
      expect(await service.getEligibleMemberIdentities(company.id + 1)).toBeNull();
      expect(companyRepo.findMembersIncludeUserState).not.toHaveBeenCalled();
    });

    it("returns null when there is no company", async () => {
      companyRepo.findFirst.mockResolvedValue(null);
      expect(await service.getEligibleMemberIdentities(1)).toBeNull();
    });

    it("returns ids and usernames of eligible members only", async () => {
      companyRepo.findMembersIncludeUserState.mockResolvedValue([
        member(1),
        member(2, { locked: true }),
        member(3, { showOnCompanyPage: false }),
        member(4, { username: "dana" }),
      ]);

      expect(await service.getEligibleMemberIdentities(1)).toEqual({
        userIds: [1, 4],
        usernames: ["user1", "dana"],
      });
      expect(companyRepo.findMembersIncludeUserState).toHaveBeenCalledTimes(1);
    });
  });

  describe("assertUpdateAllowed", () => {
    const asCompanyEvent = () =>
      eventRepo.findByIdIncludeTeam.mockResolvedValue({ id: 10, teamId: 1, team: { isCompany: true } });

    it("allows anything on a non-company event", async () => {
      eventRepo.findByIdIncludeTeam.mockResolvedValue({ id: 10, teamId: 2, team: { isCompany: false } });
      await expect(
        service.assertUpdateAllowed({
          id: 10,
          hosts: [],
          price: 500,
          locations: [{ type: "integrations:daily" }],
        })
      ).resolves.toBeUndefined();
      eventRepo.findByIdIncludeTeam.mockResolvedValue(null);
      await expect(service.assertUpdateAllowed({ id: 10, hosts: [] })).resolves.toBeUndefined();
    });

    it("allows normal changes", async () => {
      asCompanyEvent();
      await expect(
        service.assertUpdateAllowed({
          id: 10,
          title: "New title",
          children: [],
          users: [],
          schedulingType: "ROUND_ROBIN",
          schedule: null,
          assignAllTeamMembers: false,
          locations: [{ type: "link", link: "https://example.com" }],
        })
      ).resolves.toBeUndefined();
    });

    it.each([
      [{ locations: [{ type: "integrations:daily" }] }],
      [{ locations: [{ type: "inPerson", address: "x" }, { type: "integrations:google:meet" }] }],
      [{ locations: [{ nope: true }] }],
      [{ locations: [{ type: "link", link: "javascript:alert(1)" }] }],
      [{ locations: [{ type: "link" }] }],
    ])("refuses locations %j", async (patch) => {
      asCompanyEvent();
      await rejectsWith(
        service.assertUpdateAllowed({ id: 10, ...patch }),
        "company_event_location_not_allowed"
      );
    });

    it("refuses a price and a payment app", async () => {
      asCompanyEvent();
      await rejectsWith(
        service.assertUpdateAllowed({ id: 10, price: 100 }),
        "company_event_payments_not_allowed"
      );
      await rejectsWith(
        service.assertUpdateAllowed({
          id: 10,
          metadata: { apps: { stripe: { enabled: true, price: 100, currency: "usd" } } },
        }),
        "company_event_payments_not_allowed"
      );
    });

    it.each([
      [{ schedulingType: "COLLECTIVE" }],
      [{ schedulingType: "MANAGED" }],
      [{ hosts: [] }],
      [{ hostGroups: [] }],
      [{ children: [{ owner: {} }] }],
      [{ users: [1] }],
      [{ assignAllTeamMembers: true }],
      [{ assignRRMembersUsingSegment: true }],
      [{ isRRWeightsEnabled: true }],
      [{ enablePerHostLocations: true }],
      [{ schedule: 4 }],
      [{ restrictionScheduleId: 4 }],
      [{ destinationCalendar: { integration: "google_calendar", externalId: "x" } }],
    ])("refuses setting %j", async (patch) => {
      asCompanyEvent();
      await rejectsWith(
        service.assertUpdateAllowed({ id: 10, ...patch }),
        "company_event_setting_not_allowed"
      );
    });
  });
});
