import prisma from "@calcom/prisma";
import { MembershipRole } from "@calcom/prisma/enums";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listWithTeamHandler } from "./listWithTeam.handler";

const runId = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

let userId: number;
let username: string;
let acceptedTeam: { id: number; name: string };
let pendingTeam: { id: number; name: string };
let personalEventTypeId: number;
let acceptedTeamEventTypeId: number;
let pendingTeamEventTypeId: number;

describe("listWithTeamHandler - integration", () => {
  beforeAll(async () => {
    username = `listwithteam-user-${runId}`;
    const user = await prisma.user.create({
      data: {
        username,
        email: `listwithteam-user-${runId}@example.com`,
        name: "ListWithTeam User",
      },
      select: { id: true },
    });
    userId = user.id;

    acceptedTeam = await prisma.team.create({
      data: { name: `ListWithTeam Accepted ${runId}`, slug: `listwithteam-accepted-${runId}` },
      select: { id: true, name: true },
    });
    pendingTeam = await prisma.team.create({
      data: { name: `ListWithTeam Pending ${runId}`, slug: `listwithteam-pending-${runId}` },
      select: { id: true, name: true },
    });

    await prisma.membership.create({
      data: { teamId: acceptedTeam.id, userId, role: MembershipRole.MEMBER, accepted: true },
    });
    await prisma.membership.create({
      data: { teamId: pendingTeam.id, userId, role: MembershipRole.MEMBER, accepted: false },
    });

    const personal = await prisma.eventType.create({
      data: {
        title: `ListWithTeam Personal ${runId}`,
        slug: `listwithteam-personal-${runId}`,
        length: 30,
        userId,
      },
      select: { id: true },
    });
    personalEventTypeId = personal.id;

    const acceptedTeamEventType = await prisma.eventType.create({
      data: {
        title: `ListWithTeam Accepted Team ET ${runId}`,
        slug: `listwithteam-accepted-et-${runId}`,
        length: 45,
        teamId: acceptedTeam.id,
      },
      select: { id: true },
    });
    acceptedTeamEventTypeId = acceptedTeamEventType.id;

    const pendingTeamEventType = await prisma.eventType.create({
      data: {
        title: `ListWithTeam Pending Team ET ${runId}`,
        slug: `listwithteam-pending-et-${runId}`,
        length: 60,
        teamId: pendingTeam.id,
      },
      select: { id: true },
    });
    pendingTeamEventTypeId = pendingTeamEventType.id;
  });

  afterAll(async () => {
    try {
      const eventTypeIds = [personalEventTypeId, acceptedTeamEventTypeId, pendingTeamEventTypeId].filter(
        Boolean
      );
      if (eventTypeIds.length > 0) {
        await prisma.eventType.deleteMany({ where: { id: { in: eventTypeIds } } });
      }
      const teamIds = [acceptedTeam?.id, pendingTeam?.id].filter(Boolean);
      if (teamIds.length > 0) {
        await prisma.membership.deleteMany({ where: { teamId: { in: teamIds }, userId } });
        await prisma.team.deleteMany({ where: { id: { in: teamIds } } });
      }
      if (userId) {
        await prisma.user.deleteMany({ where: { id: userId } });
      }
    } catch (error) {
      console.warn("Test cleanup failed:", error);
    }
  });

  it("maps a personal event type with username and no team", async () => {
    const result = await listWithTeamHandler({ ctx: { user: { id: userId } } });

    const personal = result.find((et) => et.id === personalEventTypeId);
    expect(personal).toEqual({
      id: personalEventTypeId,
      team: null,
      title: `ListWithTeam Personal ${runId}`,
      slug: `listwithteam-personal-${runId}`,
      length: 30,
      username,
    });
  });

  it("maps a team event type of an accepted membership with team and null username", async () => {
    const result = await listWithTeamHandler({ ctx: { user: { id: userId } } });

    const teamEventType = result.find((et) => et.id === acceptedTeamEventTypeId);
    expect(teamEventType).toEqual({
      id: acceptedTeamEventTypeId,
      team: { id: acceptedTeam.id, name: acceptedTeam.name },
      title: `ListWithTeam Accepted Team ET ${runId}`,
      slug: `listwithteam-accepted-et-${runId}`,
      length: 45,
      username: null,
    });
  });

  it("excludes event types of teams where the membership is not accepted", async () => {
    const result = await listWithTeamHandler({ ctx: { user: { id: userId } } });

    expect(result.map((et) => et.id)).not.toContain(pendingTeamEventTypeId);
  });
});
