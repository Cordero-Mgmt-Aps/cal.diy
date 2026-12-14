import type { PrismaClient } from "@calcom/prisma";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { findByUidIncludeEventType, findByIdIncludeEventType, getUserOrganizationAndTeams, isInstanceAdmin } =
  vi.hoisted(() => ({
    findByUidIncludeEventType: vi.fn(),
    findByIdIncludeEventType: vi.fn(),
    getUserOrganizationAndTeams: vi.fn(),
    isInstanceAdmin: vi.fn(),
  }));

vi.mock("@calcom/features/bookings/repositories/BookingRepository", () => ({
  BookingRepository: class {
    findByUidIncludeEventType = findByUidIncludeEventType;
    findByIdIncludeEventType = findByIdIncludeEventType;
  },
}));

vi.mock("@calcom/features/users/repositories/UserRepository", () => ({
  UserRepository: class {
    getUserOrganizationAndTeams = getUserOrganizationAndTeams;
    isAdminOfTeamOrParentOrg = vi.fn().mockResolvedValue(false);
  },
}));

vi.mock("@calcom/features/company/di/CompanyService.container", () => ({
  getCompanyService: () => ({ isInstanceAdmin }),
}));

import { BookingAccessService } from "@calcom/features/bookings/services/BookingAccessService";

const COMPANY_TEAM_ID = 1;
const HOST_A = 10;
const HOST_B = 11;
const COLLEAGUE_C = 12;
const COLLEAGUE_D = 13;
const INSTANCE_ADMIN = 99;

const companyBooking = {
  userId: HOST_A,
  user: { id: HOST_A, email: "a@example.com" },
  attendees: [{ email: "guest@example.com" }],
  eventType: {
    teamId: COMPANY_TEAM_ID,
    parent: null,
    users: [],
    hosts: [
      { userId: HOST_A, user: { email: "a@example.com" } },
      { userId: HOST_B, user: { email: "b@example.com" } },
    ],
  },
};

const personalBooking = {
  userId: COLLEAGUE_C,
  user: { id: COLLEAGUE_C, email: "c@example.com" },
  attendees: [{ email: "guest@example.com" }],
  eventType: null,
};

describe("BookingAccessService with the instance-admin permission rule", () => {
  const service = new BookingAccessService({} as PrismaClient);

  beforeEach(() => {
    vi.clearAllMocks();
    isInstanceAdmin.mockImplementation(async (userId: number) => userId === INSTANCE_ADMIN);
    findByUidIncludeEventType.mockImplementation(async ({ bookingUid }: { bookingUid: string }) =>
      bookingUid === "company-booking" ? companyBooking : personalBooking
    );
    findByIdIncludeEventType.mockResolvedValue(null);
    getUserOrganizationAndTeams.mockResolvedValue({
      organizationId: null,
      teams: [{ teamId: COMPANY_TEAM_ID }],
    });
  });

  const access = (userId: number, bookingUid: string) =>
    service.doesUserIdHaveAccessToBooking({ userId, bookingUid });

  it("refuses a colleague who is neither organizer nor host, for a company booking and a personal one", async () => {
    expect(await access(COLLEAGUE_D, "company-booking")).toBe(false);
    expect(await access(COLLEAGUE_D, "personal-booking")).toBe(false);
  });

  it("refuses a host of the event who is not the assigned host", async () => {
    expect(await access(HOST_B, "company-booking")).toBe(false);
  });

  it("keeps access for the assigned host and for the owner of a personal booking", async () => {
    expect(await access(HOST_A, "company-booking")).toBe(true);
    expect(await access(COLLEAGUE_C, "personal-booking")).toBe(true);
  });

  it("gives the instance admin access to both bookings without being a member or host", async () => {
    expect(await access(INSTANCE_ADMIN, "company-booking")).toBe(true);
    expect(await access(INSTANCE_ADMIN, "personal-booking")).toBe(true);
  });

  it("refuses a booking that does not exist", async () => {
    findByUidIncludeEventType.mockResolvedValue(null);
    expect(await access(INSTANCE_ADMIN, "missing")).toBe(false);
  });
});
