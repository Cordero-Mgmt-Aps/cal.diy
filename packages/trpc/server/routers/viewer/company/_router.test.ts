import { ErrorWithCode } from "@calcom/lib/errors";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCallerFactory } from "../../../trpc";
import { companyRouter } from "./_router";

const { serviceMock } = vi.hoisted(() => ({
  serviceMock: {
    getForAdmin: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    searchUsers: vi.fn(),
    addMember: vi.fn(),
    removeMember: vi.fn(),
    setMemberVisibility: vi.fn(),
    getCompanySlugForMember: vi.fn(),
  },
}));

vi.mock("@calcom/features/company/di/CompanyService.container", () => ({
  getCompanyService: () => serviceMock,
}));

vi.mock("@calcom/features/auth/lib/userFromSessionUtils", () => ({
  getUserSession: vi.fn(async (ctx: { user: unknown }) => ({ user: ctx.user, session: {} })),
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: vi.fn(),
  setUser: vi.fn(),
}));

const { eventServiceMock } = vi.hoisted(() => ({
  eventServiceMock: {
    listForAdmin: vi.fn(),
    createEvent: vi.fn(),
    setHosts: vi.fn(),
    deleteEvent: vi.fn(),
  },
}));

vi.mock("@calcom/features/company/di/CompanyEventTypeService.container", () => ({
  getCompanyEventTypeService: () => eventServiceMock,
}));

const createCaller = createCallerFactory(companyRouter);

const callerFor = (role: "ADMIN" | "USER") =>
  createCaller({
    user: { id: 1, role },
  } as unknown as Parameters<typeof createCaller>[0]);

const validEvent = {
  title: "Intro call",
  slug: "intro-call",
  length: 30,
  location: { type: "phone" as const },
};

const adminCalls: [string, (caller: ReturnType<typeof callerFor>) => Promise<unknown>][] = [
  ["get", (c) => c.get()],
  ["create", (c) => c.create({ name: "Acme", slug: "acme" })],
  ["update", (c) => c.update({ name: "Acme" })],
  ["searchUsers", (c) => c.searchUsers({ search: "an" })],
  ["addMember", (c) => c.addMember({ userId: 2 })],
  ["removeMember", (c) => c.removeMember({ userId: 2 })],
  ["setMemberVisibility", (c) => c.setMemberVisibility({ userId: 2, showOnCompanyPage: false })],
  ["listEvents", (c) => c.listEvents()],
  ["createEvent", (c) => c.createEvent(validEvent)],
  ["setEventHosts", (c) => c.setEventHosts({ eventTypeId: 5, userIds: [1] })],
  ["deleteEvent", (c) => c.deleteEvent({ eventTypeId: 5 })],
];

describe("companyRouter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("as a non-admin", () => {
    it.each(adminCalls)("%s is FORBIDDEN and does not reach the service", async (_name, call) => {
      await expect(call(callerFor("USER"))).rejects.toMatchObject({ code: "FORBIDDEN" });

      for (const method of [...Object.values(serviceMock), ...Object.values(eventServiceMock)]) {
        expect(method).not.toHaveBeenCalled();
      }
    });

    it("myCompany returns the slug of the user's company", async () => {
      serviceMock.getCompanySlugForMember.mockResolvedValue({ slug: "acme" });

      const result = await callerFor("USER").myCompany();

      expect(result).toEqual({ slug: "acme" });
      expect(serviceMock.getCompanySlugForMember).toHaveBeenCalledWith(1);
    });
  });

  describe("as an admin", () => {
    it("create reaches the service with the normalized slug", async () => {
      serviceMock.create.mockResolvedValue({ id: 1 });

      await callerFor("ADMIN").create({ name: "Acme", slug: "My Co" });

      expect(serviceMock.create).toHaveBeenCalledWith({ name: "Acme", slug: "my-co" });
    });

    it("surfaces a service BadRequest as BAD_REQUEST with the i18n key", async () => {
      serviceMock.create.mockRejectedValue(ErrorWithCode.Factory.BadRequest("company_already_exists"));

      await expect(callerFor("ADMIN").create({ name: "Acme", slug: "acme" })).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "company_already_exists",
      });
    });

    it("surfaces a service NotFound as NOT_FOUND", async () => {
      serviceMock.addMember.mockRejectedValue(ErrorWithCode.Factory.NotFound("company_not_found"));

      await expect(callerFor("ADMIN").addMember({ userId: 2 })).rejects.toMatchObject({
        code: "NOT_FOUND",
        message: "company_not_found",
      });
    });

    it("rejects an invalid slug before reaching the service", async () => {
      await expect(callerFor("ADMIN").create({ name: "Acme", slug: "a_b" })).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
      expect(serviceMock.create).not.toHaveBeenCalled();
    });

    it("rejects a non-positive user id", async () => {
      await expect(callerFor("ADMIN").addMember({ userId: 0 })).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    });

    it("setMemberVisibility passes the flag to the service", async () => {
      await callerFor("ADMIN").setMemberVisibility({ userId: 2, showOnCompanyPage: false });

      expect(serviceMock.setMemberVisibility).toHaveBeenCalledWith(2, false);
    });

    it("searchUsers trims the search term", async () => {
      serviceMock.searchUsers.mockResolvedValue([]);

      await callerFor("ADMIN").searchUsers({ search: "  an  " });

      expect(serviceMock.searchUsers).toHaveBeenCalledWith("an");
    });

    it("listEvents returns the service result", async () => {
      eventServiceMock.listForAdmin.mockResolvedValue({ events: [] });

      expect(await callerFor("ADMIN").listEvents()).toEqual({ events: [] });
    });

    it("createEvent reaches the service with the parsed input", async () => {
      eventServiceMock.createEvent.mockResolvedValue({ id: 5, slug: "intro-call" });

      const result = await callerFor("ADMIN").createEvent(validEvent);

      expect(result).toEqual({ id: 5, slug: "intro-call" });
      expect(eventServiceMock.createEvent).toHaveBeenCalledWith(validEvent);
    });

    it("createEvent surfaces company_event_slug_taken as BAD_REQUEST", async () => {
      eventServiceMock.createEvent.mockRejectedValue(
        ErrorWithCode.Factory.BadRequest("company_event_slug_taken")
      );

      await expect(callerFor("ADMIN").createEvent(validEvent)).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "company_event_slug_taken",
      });
    });

    it("createEvent rejects an invalid length before reaching the service", async () => {
      await expect(callerFor("ADMIN").createEvent({ ...validEvent, length: 0 })).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
      expect(eventServiceMock.createEvent).not.toHaveBeenCalled();
    });

    it("setEventHosts passes the input to the service, allowing an empty selection", async () => {
      await callerFor("ADMIN").setEventHosts({ eventTypeId: 5, userIds: [] });

      expect(eventServiceMock.setHosts).toHaveBeenCalledWith({ eventTypeId: 5, userIds: [] });
    });

    it("deleteEvent passes the event type id to the service", async () => {
      await callerFor("ADMIN").deleteEvent({ eventTypeId: 5 });

      expect(eventServiceMock.deleteEvent).toHaveBeenCalledWith(5);
    });
  });
});
