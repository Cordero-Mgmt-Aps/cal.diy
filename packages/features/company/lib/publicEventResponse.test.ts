import { beforeEach, describe, expect, it, vi } from "vitest";

const getEligibleMemberIdentities = vi.fn();

vi.mock("@calcom/features/company/di/CompanyEventTypeService.container", () => ({
  getCompanyEventTypeService: () => ({ getEligibleMemberIdentities }),
}));

import { toPublicEventResponse } from "./publicEventResponse";

const event = (teamId: number | null) => ({
  teamId,
  owner: null,
  team: null,
  metadata: { multipleDuration: [15, 30] },
  subsetOfHosts: [
    { user: { id: 1, username: "ana", metadata: { stripeCustomerId: "cus_secret" } } },
    { user: { id: 2, username: "bo", metadata: null } },
  ],
  subsetOfUsers: [{ username: "ana" }, { username: "bo" }],
});

describe("toPublicEventResponse", () => {
  beforeEach(() => {
    getEligibleMemberIdentities.mockReset();
  });

  it("does not query the company for an event without a team", async () => {
    const result = await toPublicEventResponse(event(null));

    expect(getEligibleMemberIdentities).not.toHaveBeenCalled();
    expect(result.subsetOfHosts).toHaveLength(2);
    expect(result.metadata).toEqual({ multipleDuration: [15, 30] });
    expect(JSON.stringify(result)).not.toContain("cus_secret");
  });

  it("drops hosts and users that are not eligible", async () => {
    getEligibleMemberIdentities.mockResolvedValue({ userIds: [1], usernames: ["ana"] });

    const result = await toPublicEventResponse(event(7));

    expect(getEligibleMemberIdentities).toHaveBeenCalledWith(7);
    expect(result.subsetOfHosts.map((host) => host.user.id)).toEqual([1]);
    expect(result.subsetOfUsers.map((user) => user.username)).toEqual(["ana"]);
    expect(result.metadata).toEqual({ multipleDuration: [15, 30] });
    expect(JSON.stringify(result)).not.toContain("cus_secret");
  });

  it("returns no users for a company event with no hosts", async () => {
    getEligibleMemberIdentities.mockResolvedValue({ userIds: [1], usernames: ["ana"] });

    const result = await toPublicEventResponse({
      ...event(7),
      subsetOfHosts: [],
      subsetOfUsers: [{ username: "bo" }],
    });

    expect(result.subsetOfHosts).toEqual([]);
    expect(result.subsetOfUsers).toEqual([]);
  });

  it("keeps eligible hosts and still filters a user that is not eligible", async () => {
    getEligibleMemberIdentities.mockResolvedValue({ userIds: [1, 2], usernames: ["ana", "bo"] });

    const result = await toPublicEventResponse({
      ...event(7),
      subsetOfUsers: [{ username: "ana" }, { username: "bo" }, { username: "eve" }],
    });

    expect(result.subsetOfHosts.map((host) => host.user.id)).toEqual([1, 2]);
    expect(result.subsetOfUsers.map((user) => user.username)).toEqual(["ana", "bo"]);
  });

  it("keeps every host of a team that is not the company", async () => {
    getEligibleMemberIdentities.mockResolvedValue(null);

    const result = await toPublicEventResponse(event(8));

    expect(getEligibleMemberIdentities).toHaveBeenCalledWith(8);
    expect(result.subsetOfHosts).toHaveLength(2);
    expect(result.subsetOfUsers).toHaveLength(2);
  });
});
