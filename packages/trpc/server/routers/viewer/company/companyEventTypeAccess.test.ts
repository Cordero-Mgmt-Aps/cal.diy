import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCallerFactory } from "../../../trpc";

const SESSION_ADMIN_ID = 99;
const HOST_ID = 11;
const COLLEAGUE_ID = 13;
const PERSONAL_OWNER_ID = 7;
const COMPANY_TEAM_ID = 1;
const OTHER_TEAM_ID = 2;
const COMPANY_EVENT_ID = 100;
const PERSONAL_EVENT_ID = 200;

const { prismaMock, handlers, companyServiceMock, companyRepositoryMock, companyEventTypeRepositoryMock } =
  vi.hoisted(() => ({
    prismaMock: {
      eventType: { findUnique: vi.fn() },
      booking: { findUniqueOrThrow: vi.fn(), findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    },
    handlers: {
      getHandler: vi.fn(),
      getEventTypesFromGroup: vi.fn(),
      deleteHandler: vi.fn(),
      updateHandler: vi.fn(),
      duplicateHandler: vi.fn(),
      getHostsForAssignmentHandler: vi.fn(),
      getHostsForAvailabilityHandler: vi.fn(),
      createWebhookHandler: vi.fn(),
    },
    companyServiceMock: { isInstanceAdmin: vi.fn(), getForAdmin: vi.fn() },
    companyRepositoryMock: { findFirst: vi.fn(), findMembersIncludeUserState: vi.fn() },
    companyEventTypeRepositoryMock: { findByIdIncludeTeam: vi.fn() },
  }));

vi.mock("@calcom/prisma", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@calcom/prisma")>()),
  prisma: prismaMock,
  default: prismaMock,
}));

vi.mock("@calcom/features/company/di/CompanyService.container", () => ({
  getCompanyService: () => companyServiceMock,
}));

vi.mock("@calcom/features/company/di/CompanyEventTypeService.container", async () => {
  const { CompanyEventTypeService } = await import(
    "@calcom/features/company/services/CompanyEventTypeService"
  );
  const service = new CompanyEventTypeService({
    companyRepository: companyRepositoryMock,
    companyEventTypeRepository: companyEventTypeRepositoryMock,
  } as unknown as ConstructorParameters<typeof CompanyEventTypeService>[0]);
  return { getCompanyEventTypeService: () => service };
});

vi.mock("@calcom/features/auth/lib/userFromSessionUtils", () => ({
  getUserSession: vi.fn(async (ctx: { user: unknown }) => ({ user: ctx.user, session: {} })),
}));

vi.mock("@calcom/app-store/_utils/getDefaultLocations", () => ({
  getDefaultLocations: vi.fn(async () => []),
}));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), setUser: vi.fn() }));

vi.mock("../eventTypes/get.handler", () => ({ getHandler: handlers.getHandler }));
vi.mock("../eventTypes/getEventTypesFromGroup.handler", () => ({
  getEventTypesFromGroup: handlers.getEventTypesFromGroup,
}));
vi.mock("../eventTypes/delete.handler", () => ({ deleteHandler: handlers.deleteHandler }));
vi.mock("../eventTypes/heavy/update.handler", () => ({ updateHandler: handlers.updateHandler }));
vi.mock("../eventTypes/heavy/duplicate.handler", () => ({ duplicateHandler: handlers.duplicateHandler }));
vi.mock("../eventTypes/getHostsForAssignment.handler", () => ({
  getHostsForAssignmentHandler: handlers.getHostsForAssignmentHandler,
}));
vi.mock("../eventTypes/getHostsForAvailability.handler", () => ({
  getHostsForAvailabilityHandler: handlers.getHostsForAvailabilityHandler,
}));
vi.mock("../webhook/create.handler", () => ({ createHandler: handlers.createWebhookHandler }));

import { bookingsRouter } from "../bookings/_router";
import { eventTypesRouter } from "../eventTypes/_router";
import { eventTypesRouter as heavyEventTypesRouter } from "../eventTypes/heavy/_router";
import { webhookRouter } from "../webhook/_router";

type SessionUser = { id: number; role: "ADMIN" | "USER" };

const createEventTypesCaller = createCallerFactory(eventTypesRouter);
const createHeavyCaller = createCallerFactory(heavyEventTypesRouter);
const createWebhookCaller = createCallerFactory(webhookRouter);
const createBookingsCaller = createCallerFactory(bookingsRouter);

const eventTypesCaller = (user: SessionUser) =>
  createEventTypesCaller({ user, prisma: prismaMock } as unknown as Parameters<
    typeof createEventTypesCaller
  >[0]);
const heavyCaller = (user: SessionUser) =>
  createHeavyCaller({
    user: { ...user, profile: { id: null } },
    prisma: prismaMock,
  } as unknown as Parameters<typeof createHeavyCaller>[0]);
const webhookCaller = (user: SessionUser) =>
  createWebhookCaller({ user, prisma: prismaMock } as unknown as Parameters<typeof createWebhookCaller>[0]);
const bookingsCaller = (user: SessionUser) =>
  createBookingsCaller({ user, prisma: prismaMock, traceContext: {} } as unknown as Parameters<
    typeof createBookingsCaller
  >[0]);

const host: SessionUser = { id: HOST_ID, role: "USER" };
const colleague: SessionUser = { id: COLLEAGUE_ID, role: "USER" };
const admin: SessionUser = { id: SESSION_ADMIN_ID, role: "ADMIN" };
const personalOwner: SessionUser = { id: PERSONAL_OWNER_ID, role: "USER" };

describe("company event access through the real router middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    companyServiceMock.isInstanceAdmin.mockImplementation(
      async (userId: number) => userId === SESSION_ADMIN_ID
    );
    companyServiceMock.getForAdmin.mockResolvedValue({ id: COMPANY_TEAM_ID, members: [] });
    companyRepositoryMock.findFirst.mockResolvedValue({ id: COMPANY_TEAM_ID });
    companyEventTypeRepositoryMock.findByIdIncludeTeam.mockImplementation(async (id: number) => ({
      id,
      teamId: id === COMPANY_EVENT_ID ? COMPANY_TEAM_ID : null,
      team: id === COMPANY_EVENT_ID ? { isCompany: true } : null,
    }));
    prismaMock.eventType.findUnique.mockImplementation(async ({ where }: { where: { id: number } }) => {
      if (where.id === COMPANY_EVENT_ID) {
        return {
          id: COMPANY_EVENT_ID,
          userId: null,
          teamId: COMPANY_TEAM_ID,
          users: [],
          team: { members: [{ userId: HOST_ID }, { userId: COLLEAGUE_ID }] },
        };
      }
      if (where.id === PERSONAL_EVENT_ID) {
        return {
          id: PERSONAL_EVENT_ID,
          userId: PERSONAL_OWNER_ID,
          teamId: null,
          users: [{ id: PERSONAL_OWNER_ID }],
          team: null,
        };
      }
      return null;
    });
  });

  describe("as a company member who is a host of the event", () => {
    it("is FORBIDDEN on every team event procedure and no handler runs", async () => {
      const calls: Array<() => Promise<unknown>> = [
        () => eventTypesCaller(host).get({ id: COMPANY_EVENT_ID }),
        () => eventTypesCaller(host).delete({ id: COMPANY_EVENT_ID }),
        () => eventTypesCaller(host).getHostsForAssignment({ eventTypeId: COMPANY_EVENT_ID }),
        () => eventTypesCaller(host).getHostsForAvailability({ eventTypeId: COMPANY_EVENT_ID }),
        () => heavyCaller(host).update({ id: COMPANY_EVENT_ID, title: "Renamed" }),
        () =>
          heavyCaller(host).duplicate({
            id: COMPANY_EVENT_ID,
            slug: "copy",
            title: "Copy",
            description: "",
            length: 30,
          }),
      ];

      for (const call of calls) {
        await expect(call()).rejects.toMatchObject({ code: "FORBIDDEN" });
      }

      expect(handlers.getHandler).not.toHaveBeenCalled();
      expect(handlers.deleteHandler).not.toHaveBeenCalled();
      expect(handlers.updateHandler).not.toHaveBeenCalled();
      expect(handlers.duplicateHandler).not.toHaveBeenCalled();
      expect(handlers.getHostsForAssignmentHandler).not.toHaveBeenCalled();
      expect(handlers.getHostsForAvailabilityHandler).not.toHaveBeenCalled();
    });
  });

  describe("a mismatched id and eventTypeId", () => {
    it("is rejected on delete and get for a non-admin and no handler runs", async () => {
      await expect(
        eventTypesCaller(personalOwner).delete({
          id: COMPANY_EVENT_ID,
          eventTypeId: PERSONAL_EVENT_ID,
        } as Parameters<ReturnType<typeof eventTypesCaller>["delete"]>[0])
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      await expect(
        eventTypesCaller(personalOwner).get({
          id: COMPANY_EVENT_ID,
          eventTypeId: PERSONAL_EVENT_ID,
        } as Parameters<ReturnType<typeof eventTypesCaller>["get"]>[0])
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });

      expect(handlers.deleteHandler).not.toHaveBeenCalled();
      expect(handlers.getHandler).not.toHaveBeenCalled();
      expect(prismaMock.eventType.findUnique).not.toHaveBeenCalled();
    });
  });

  describe("listing event types of a group", () => {
    const groupInput = (teamId: number) => ({
      limit: 10,
      group: { teamId, parentId: null },
    });

    it("is FORBIDDEN on the company team for a non-admin", async () => {
      await expect(
        eventTypesCaller(colleague).getEventTypesFromGroup(groupInput(COMPANY_TEAM_ID))
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(handlers.getEventTypesFromGroup).not.toHaveBeenCalled();
    });

    it("reaches the handler for the admin", async () => {
      await eventTypesCaller(admin).getEventTypesFromGroup(groupInput(COMPANY_TEAM_ID));
      expect(handlers.getEventTypesFromGroup).toHaveBeenCalledTimes(1);
    });
  });

  describe("as the instance admin who is not a member", () => {
    it("passes the middleware for get, update and delete", async () => {
      await eventTypesCaller(admin).get({ id: COMPANY_EVENT_ID });
      await heavyCaller(admin).update({ id: COMPANY_EVENT_ID, title: "Renamed" });
      await eventTypesCaller(admin).delete({ id: COMPANY_EVENT_ID });

      expect(handlers.getHandler).toHaveBeenCalledTimes(1);
      expect(handlers.updateHandler).toHaveBeenCalledTimes(1);
      expect(handlers.deleteHandler).toHaveBeenCalledTimes(1);
    });
  });

  describe("updating a company event as the instance admin", () => {
    const rejected = async (extra: Record<string, unknown>) => {
      await expect(
        heavyCaller(admin).update({ id: COMPANY_EVENT_ID, ...extra } as Parameters<
          ReturnType<typeof heavyCaller>["update"]
        >[0])
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(handlers.updateHandler).not.toHaveBeenCalled();
    };

    it("refuses Cal Video and Google Meet locations", async () => {
      await rejected({ locations: [{ type: "integrations:daily" }] });
      await rejected({ locations: [{ type: "integrations:google:meet" }] });
    });

    it("refuses an enabled payment app", async () => {
      await rejected({
        metadata: { apps: { stripe: { enabled: true, price: 100, currency: "usd" } } },
      });
    });

    it("refuses hosts and a schedule", async () => {
      await rejected({ hosts: [{ userId: HOST_ID, isFixed: false }] });
      await rejected({ schedule: 5 });
    });

    it("lets a title change through", async () => {
      await heavyCaller(admin).update({ id: COMPANY_EVENT_ID, title: "Renamed" });
      expect(handlers.updateHandler).toHaveBeenCalledTimes(1);
    });
  });

  describe("searching team members", () => {
    it("is FORBIDDEN on the company team for a non-admin", async () => {
      await expect(
        eventTypesCaller(host).searchTeamMembers({ teamId: COMPANY_TEAM_ID, limit: 20 })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    });
  });

  describe("creating an event on a team", () => {
    const createInput = (teamId: number) => ({
      title: "Intro",
      slug: "intro",
      length: 30,
      teamId,
      schedulingType: "ROUND_ROBIN" as const,
    });

    it("is refused on the company team for the user and for the admin", async () => {
      await expect(heavyCaller(host).create(createInput(COMPANY_TEAM_ID))).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "company_events_managed_on_company_screen",
      });
      await expect(heavyCaller(admin).create(createInput(COMPANY_TEAM_ID))).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "company_events_managed_on_company_screen",
      });
    });

    it("is refused on another team for a non-admin", async () => {
      await expect(heavyCaller(host).create(createInput(OTHER_TEAM_ID))).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
    });
  });

  describe("a personal event", () => {
    it("is reachable by its owner and FORBIDDEN for another user", async () => {
      await eventTypesCaller(personalOwner).get({ id: PERSONAL_EVENT_ID });
      expect(handlers.getHandler).toHaveBeenCalledTimes(1);

      await expect(eventTypesCaller(colleague).get({ id: PERSONAL_EVENT_ID })).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      expect(handlers.getHandler).toHaveBeenCalledTimes(1);
    });
  });

  describe("webhooks on a company event", () => {
    it("are FORBIDDEN for the admin too, because company events have no owner user", async () => {
      const input = {
        eventTypeId: COMPANY_EVENT_ID,
        subscriberUrl: "https://example.com/hook",
        eventTriggers: ["BOOKING_CREATED" as const],
        active: true,
        payloadTemplate: null,
      };
      prismaMock.eventType.findUnique.mockResolvedValue({ id: COMPANY_EVENT_ID, userId: null });

      await expect(webhookCaller(admin).create(input)).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(webhookCaller(host).create(input)).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(handlers.createWebhookHandler).not.toHaveBeenCalled();
    });
  });

  describe("confirming a pending company booking", () => {
    it("is UNAUTHORIZED for a colleague who is neither organizer nor host, and nothing is updated", async () => {
      const pendingBooking = {
        id: 500,
        uid: "pending-booking",
        status: "PENDING",
        userId: 10,
        user: { id: 10, email: "a@example.com" },
        attendees: [{ email: "guest@example.com" }],
        eventType: {
          teamId: COMPANY_TEAM_ID,
          parent: null,
          users: [],
          hosts: [
            { userId: 10, user: { email: "a@example.com" } },
            { userId: HOST_ID, user: { email: "b@example.com" } },
          ],
        },
      };
      prismaMock.booking.findUniqueOrThrow.mockResolvedValue(pendingBooking);
      prismaMock.booking.findUnique.mockResolvedValue(pendingBooking);

      await expect(
        bookingsCaller(colleague).confirm({ bookingId: 500, confirmed: true })
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });

      expect(prismaMock.booking.update).not.toHaveBeenCalled();
      expect(prismaMock.booking.updateMany).not.toHaveBeenCalled();
    });
  });
});
