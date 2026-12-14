import type { BookingRepository } from "@calcom/features/bookings/repositories/BookingRepository";
import type { HostRepository } from "@calcom/features/host/repositories/HostRepository";
import type { PrismaOOORepository } from "@calcom/features/ooo/repositories/PrismaOOORepository";
import type { UserRepository } from "@calcom/features/users/repositories/UserRepository";
import { RRResetInterval, RRTimestampBasis } from "@calcom/prisma/enums";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LuckyUserService } from "../../bookings/lib/getLuckyUser";

vi.mock("@calcom/features/calendars/lib/CalendarManager", () => ({
  getBusyCalendarTimes: vi.fn().mockResolvedValue({ success: true, data: [] }),
}));

type LastBookingByUser = Map<number, Date>;

const buildService = (lastBookingByUser: LastBookingByUser) => {
  const bookingRepository = {
    getAllBookingsForRoundRobin: vi.fn().mockResolvedValue([]),
  } as unknown as BookingRepository;
  const hostRepository = {
    findHostsCreatedInInterval: vi.fn().mockResolvedValue([]),
  } as unknown as HostRepository;
  const oooRepository = {
    findOOOEntriesInInterval: vi.fn().mockResolvedValue([]),
  } as unknown as PrismaOOORepository;
  const userRepository = {
    findUsersWithLastBooking: vi.fn(async ({ userIds }: { userIds: number[] }) =>
      userIds.map((id) => {
        const createdAt = lastBookingByUser.get(id);
        return { id, bookings: createdAt ? [{ createdAt }] : [] };
      })
    ),
  } as unknown as UserRepository;

  return new LuckyUserService({ bookingRepository, hostRepository, oooRepository, userRepository });
};

const buildHost = (id: number) => ({
  user: {
    id,
    email: `user${id}@example.com`,
    credentials: [],
    userLevelSelectedCalendars: [],
  },
  createdAt: new Date("2021-01-01T00:00:00Z"),
});

const buildAvailableUser = (id: number) => ({
  id,
  email: `user${id}@example.com`,
  priority: null,
  weight: null,
});

const eventType = {
  id: 1,
  isRRWeightsEnabled: false,
  team: { rrResetInterval: RRResetInterval.MONTH, rrTimestampBasis: RRTimestampBasis.CREATED_AT },
  includeNoShowInRRCalculation: false,
};

describe("company round robin rotation", () => {
  beforeEach(() => {
    vi.setSystemTime(new Date("2021-06-20T11:59:59Z"));
  });

  it("picks the lower id when neither user has a booking", async () => {
    const service = buildService(new Map());

    const winner = await service.getLuckyUser({
      availableUsers: [buildAvailableUser(2), buildAvailableUser(1)],
      eventType,
      allRRHosts: [buildHost(1), buildHost(2)],
    });

    expect(winner.id).toBe(1);
  });

  it("alternates A, B, A when each pick becomes the latest booking", async () => {
    const lastBookingByUser: LastBookingByUser = new Map();
    const service = buildService(lastBookingByUser);
    const picks: number[] = [];

    for (let i = 0; i < 3; i++) {
      const winner = await service.getLuckyUser({
        availableUsers: [buildAvailableUser(1), buildAvailableUser(2)],
        eventType,
        allRRHosts: [buildHost(1), buildHost(2)],
      });
      picks.push(winner.id);
      lastBookingByUser.set(winner.id, new Date(Date.UTC(2021, 5, 1, 10 + i)));
    }

    expect(picks).toEqual([1, 2, 1]);
  });

  it("picks the least recently booked user", async () => {
    const service = buildService(
      new Map([
        [1, new Date("2021-06-10T10:00:00Z")],
        [2, new Date("2021-06-05T10:00:00Z")],
      ])
    );

    const winner = await service.getLuckyUser({
      availableUsers: [buildAvailableUser(1), buildAvailableUser(2)],
      eventType,
      allRRHosts: [buildHost(1), buildHost(2)],
    });

    expect(winner.id).toBe(2);
  });

  it("returns the only available user without loading any data", async () => {
    const service = buildService(new Map());

    const winner = await service.getLuckyUser({
      availableUsers: [buildAvailableUser(7)],
      eventType,
      allRRHosts: [buildHost(7), buildHost(8)],
    });

    expect(winner.id).toBe(7);
    expect(service.userRepository.findUsersWithLastBooking).not.toHaveBeenCalled();
  });
});
