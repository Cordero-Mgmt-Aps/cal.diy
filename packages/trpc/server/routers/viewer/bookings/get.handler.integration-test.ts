import prisma from "@calcom/prisma";
import kysely from "@calcom/kysely";
import type { Booking, EventType, User } from "@calcom/prisma/client";
import { BookingStatus } from "@calcom/prisma/enums";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getBookings } from "./get.handler";

let user1: User;
let user2: User;
let eventType1: EventType;
let booking1: Booking;
let booking2: Booking;
let booking3: Booking;

const timestamp = Date.now();

describe("getBookings - integration", () => {
  beforeAll(async () => {
    user1 = await prisma.user.create({
      data: {
        username: `getbookings-user1-${timestamp}`,
        email: `getbookings-user1-${timestamp}@example.com`,
        name: "GetBookings User 1",
      },
    });

    user2 = await prisma.user.create({
      data: {
        username: `getbookings-user2-${timestamp}`,
        email: `getbookings-user2-${timestamp}@example.com`,
        name: "GetBookings User 2",
      },
    });

    eventType1 = await prisma.eventType.create({
      data: {
        title: `GetBookings Event ${timestamp}`,
        slug: `getbookings-event-${timestamp}`,
        length: 30,
        userId: user1.id,
      },
    });

    const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const futureDate2 = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000);
    const futureDate3 = new Date(Date.now() + 9 * 24 * 60 * 60 * 1000);

    booking1 = await prisma.booking.create({
      data: {
        uid: `getbookings-booking1-${timestamp}`,
        title: "Booking 1",
        startTime: futureDate,
        endTime: new Date(futureDate.getTime() + 30 * 60 * 1000),
        userId: user1.id,
        eventTypeId: eventType1.id,
        status: BookingStatus.ACCEPTED,
        attendees: {
          create: {
            email: user2.email,
            name: user2.name ?? "User 2",
            timeZone: "UTC",
          },
        },
      },
    });

    booking2 = await prisma.booking.create({
      data: {
        uid: `getbookings-booking2-${timestamp}`,
        title: "Booking 2",
        startTime: futureDate2,
        endTime: new Date(futureDate2.getTime() + 30 * 60 * 1000),
        userId: user1.id,
        eventTypeId: eventType1.id,
        status: BookingStatus.ACCEPTED,
        attendees: {
          create: {
            email: `getbookings-external-${timestamp}@example.com`,
            name: "External Attendee",
            timeZone: "UTC",
          },
        },
      },
    });

    booking3 = await prisma.booking.create({
      data: {
        uid: `getbookings-booking3-${timestamp}`,
        title: "Booking 3",
        startTime: futureDate3,
        endTime: new Date(futureDate3.getTime() + 30 * 60 * 1000),
        userId: user2.id,
        eventTypeId: eventType1.id,
        status: BookingStatus.ACCEPTED,
        attendees: {
          create: {
            email: user1.email,
            name: user1.name ?? "User 1",
            timeZone: "UTC",
          },
        },
      },
    });
  });

  afterAll(async () => {
    try {
      const bookingIds = [booking1?.id, booking2?.id, booking3?.id].filter(Boolean);
      if (bookingIds.length > 0) {
        await prisma.attendee.deleteMany({ where: { bookingId: { in: bookingIds } } });
        await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } });
      }
      const eventTypeIds = [eventType1?.id].filter(Boolean);
      if (eventTypeIds.length > 0) {
        await prisma.eventType.deleteMany({ where: { id: { in: eventTypeIds } } });
      }
      const userIds = [user1?.id, user2?.id].filter(Boolean);
      if (userIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    } catch (error) {
      console.warn("Test cleanup failed:", error);
    }
  });

  it("should return bookings created by the user", async () => {
    const result = await getBookings({
      user: { id: user1.id, email: user1.email, orgId: null },
      prisma,
      kysely,
      bookingListingByStatus: ["upcoming"],
      filters: {},
      take: 50,
      skip: 0,
    });

    const bookingIds = result.bookings.map((b) => b.id);
    expect(bookingIds).toContain(booking1.id);
    expect(bookingIds).toContain(booking2.id);
  });

  it("should return bookings where user is an attendee", async () => {
    const result = await getBookings({
      user: { id: user1.id, email: user1.email, orgId: null },
      prisma,
      kysely,
      bookingListingByStatus: ["upcoming"],
      filters: {},
      take: 50,
      skip: 0,
    });

    const bookingIds = result.bookings.map((b) => b.id);
    expect(bookingIds).toContain(booking3.id);
  });

  it("should not return duplicate bookings when user is both creator and attendee matches", async () => {
    const result = await getBookings({
      user: { id: user1.id, email: user1.email, orgId: null },
      prisma,
      kysely,
      bookingListingByStatus: ["upcoming"],
      filters: {},
      take: 50,
      skip: 0,
    });

    const testBookingIds = [booking1.id, booking2.id, booking3.id];
    const relevantBookingIds = result.bookings.map((b) => b.id).filter((id) => testBookingIds.includes(id));

    const uniqueIds = new Set(relevantBookingIds);
    expect(relevantBookingIds.length).toBe(uniqueIds.size);
  });

  it("should return correct totalCount without duplicates", async () => {
    const resultUser1 = await getBookings({
      user: { id: user1.id, email: user1.email, orgId: null },
      prisma,
      kysely,
      bookingListingByStatus: ["upcoming"],
      filters: {},
      take: 50,
      skip: 0,
    });

    const expectedBookingIds = [booking1.id, booking2.id, booking3.id];
    const returnedIds = resultUser1.bookings.map((b) => b.id);
    for (const id of expectedBookingIds) {
      expect(returnedIds).toContain(id);
    }
    expect(resultUser1.totalCount).toBe(resultUser1.bookings.length);
  });

  it("should respect pagination with correct ordering", async () => {
    const page1 = await getBookings({
      user: { id: user1.id, email: user1.email, orgId: null },
      prisma,
      kysely,
      bookingListingByStatus: ["upcoming"],
      filters: {},
      take: 1,
      skip: 0,
    });

    const page2 = await getBookings({
      user: { id: user1.id, email: user1.email, orgId: null },
      prisma,
      kysely,
      bookingListingByStatus: ["upcoming"],
      filters: {},
      take: 1,
      skip: 1,
    });

    expect(page1.bookings.length).toBe(1);
    expect(page2.bookings.length).toBe(1);
    expect(page1.bookings[0].id).not.toBe(page2.bookings[0].id);

    const date1 = new Date(page1.bookings[0].startTime);
    const date2 = new Date(page2.bookings[0].startTime);
    expect(date1.getTime()).toBeLessThanOrEqual(date2.getTime());
  });

  it("should return bookings for user2 including those where user2 is an attendee", async () => {
    const result = await getBookings({
      user: { id: user2.id, email: user2.email, orgId: null },
      prisma,
      kysely,
      bookingListingByStatus: ["upcoming"],
      filters: {},
      take: 50,
      skip: 0,
    });

    const bookingIds = result.bookings.map((b) => b.id);
    expect(bookingIds).toContain(booking3.id);
    expect(bookingIds).toContain(booking1.id);
  });
});

describe("getBookings - integration - teamIds filter (raw SQL)", () => {
  const teamTimestamp = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
  let owner: User;
  let team: { id: number };
  let parentEventType: EventType;
  let childEventType: EventType;
  let personalEventType: EventType;
  let parentBooking: Booking;
  let childBooking: Booking;
  let unrelatedBooking: Booking;

  const createBooking = async (suffix: string, eventTypeId: number, daysAhead: number): Promise<Booking> => {
    const start = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
    return prisma.booking.create({
      data: {
        uid: `getbookings-team-${suffix}-${teamTimestamp}`,
        title: `Team filter ${suffix}`,
        startTime: start,
        endTime: new Date(start.getTime() + 30 * 60 * 1000),
        userId: owner.id,
        eventTypeId,
        status: BookingStatus.ACCEPTED,
      },
    });
  };

  beforeAll(async () => {
    owner = await prisma.user.create({
      data: {
        username: `getbookings-team-owner-${teamTimestamp}`,
        email: `getbookings-team-owner-${teamTimestamp}@example.com`,
        name: "GetBookings Team Owner",
      },
    });

    team = await prisma.team.create({
      data: {
        name: `GetBookings Team ${teamTimestamp}`,
        slug: `getbookings-team-${teamTimestamp}`,
      },
      select: { id: true },
    });

    parentEventType = await prisma.eventType.create({
      data: {
        title: `Parent ${teamTimestamp}`,
        slug: `getbookings-parent-${teamTimestamp}`,
        length: 30,
        teamId: team.id,
      },
    });

    childEventType = await prisma.eventType.create({
      data: {
        title: `Child ${teamTimestamp}`,
        slug: `getbookings-child-${teamTimestamp}`,
        length: 30,
        userId: owner.id,
        parentId: parentEventType.id,
      },
    });

    personalEventType = await prisma.eventType.create({
      data: {
        title: `Personal ${teamTimestamp}`,
        slug: `getbookings-personal-${teamTimestamp}`,
        length: 30,
        userId: owner.id,
      },
    });

    parentBooking = await createBooking("parent", parentEventType.id, 7);
    childBooking = await createBooking("child", childEventType.id, 8);
    unrelatedBooking = await createBooking("unrelated", personalEventType.id, 9);
  });

  afterAll(async () => {
    try {
      const bookingIds = [parentBooking?.id, childBooking?.id, unrelatedBooking?.id].filter(Boolean);
      if (bookingIds.length > 0) {
        await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } });
      }
      const childIds = [childEventType?.id, personalEventType?.id].filter(Boolean);
      if (childIds.length > 0) {
        await prisma.eventType.deleteMany({ where: { id: { in: childIds } } });
      }
      if (parentEventType?.id) {
        await prisma.eventType.deleteMany({ where: { id: parentEventType.id } });
      }
      if (team?.id) {
        await prisma.team.deleteMany({ where: { id: team.id } });
      }
      if (owner?.id) {
        await prisma.user.deleteMany({ where: { id: owner.id } });
      }
    } catch (error) {
      console.warn("Test cleanup failed:", error);
    }
  });

  it("returns bookings of team event types and their managed children, and excludes unrelated ones", async () => {
    const result = await getBookings({
      user: { id: owner.id, email: owner.email, orgId: null },
      prisma,
      kysely,
      bookingListingByStatus: ["upcoming"],
      filters: { teamIds: [team.id] },
      take: 50,
      skip: 0,
    });

    const bookingIds = result.bookings.map((b) => b.id);
    expect(bookingIds).toContain(parentBooking.id);
    expect(bookingIds).toContain(childBooking.id);
    expect(bookingIds).not.toContain(unrelatedBooking.id);
  });

  it("returns the unrelated booking when no teamIds filter is applied", async () => {
    const result = await getBookings({
      user: { id: owner.id, email: owner.email, orgId: null },
      prisma,
      kysely,
      bookingListingByStatus: ["upcoming"],
      filters: {},
      take: 50,
      skip: 0,
    });

    expect(result.bookings.map((b) => b.id)).toContain(unrelatedBooking.id);
  });
});
