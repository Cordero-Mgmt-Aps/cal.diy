import { beforeEach, describe, expect, it, vi } from "vitest";

const { membershipRepoMock, eventTypeRepoMock } = vi.hoisted(() => ({
  membershipRepoMock: { findAllByUpIdIncludeTeamWithMembersAndEventTypes: vi.fn() },
  eventTypeRepoMock: { findAllByUpId: vi.fn() },
}));

vi.mock("@calcom/prisma", () => ({ default: {}, prisma: {} }));

vi.mock("@calcom/features/eventtypes/repositories/eventTypeRepository", () => ({
  EventTypeRepository: class {
    findAllByUpId = eventTypeRepoMock.findAllByUpId;
  },
}));

vi.mock("@calcom/features/membership/repositories/MembershipRepository", () => ({
  MembershipRepository: membershipRepoMock,
}));

vi.mock("@calcom/features/profile/repositories/ProfileRepository", () => ({
  ProfileRepository: {
    findByUpIdWithAuth: vi.fn(async () => ({
      username: "viewer",
      name: "Viewer",
      avatarUrl: null,
      organizationId: null,
      organization: null,
    })),
  },
}));

vi.mock("@calcom/features/users/repositories/UserRepository", () => ({
  UserRepository: class {
    enrichUsersWithTheirProfiles = vi.fn(async (users: unknown[]) => users);
  },
}));

import { getEventTypesByViewer } from "./getEventTypesByViewer";

const buildMembership = (team: { id: number; name: string; isCompany: boolean }) => ({
  role: "MEMBER",
  accepted: true,
  team: {
    ...team,
    slug: `team-${team.id}`,
    parentId: null,
    parent: null,
    isOrganization: false,
    logoUrl: null,
    metadata: null,
    members: [{ id: 1 }],
    eventTypes: [],
  },
});

describe("getEventTypesByViewer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    eventTypeRepoMock.findAllByUpId.mockResolvedValue([]);
  });

  it("leaves the company team out of the groups and keeps other teams", async () => {
    membershipRepoMock.findAllByUpIdIncludeTeamWithMembersAndEventTypes.mockResolvedValue([
      buildMembership({ id: 1, name: "Company", isCompany: true }),
      buildMembership({ id: 2, name: "Sales", isCompany: false }),
    ]);

    const result = await getEventTypesByViewer({
      id: 5,
      profile: { upId: "usr-5" },
    } as unknown as Parameters<typeof getEventTypesByViewer>[0]);

    const teamIds = result.eventTypeGroups.map((group) => group.teamId).filter((id) => id !== null);
    expect(teamIds).toEqual([2]);
    expect(result.profiles.map((profile) => profile.teamId)).not.toContain(1);
  });
});
