import { beforeEach, describe, expect, it, vi } from "vitest";

const filterEligibleHosts = vi.fn();

vi.mock("@calcom/features/company/di/CompanyEventTypeService.container", () => ({
  getCompanyEventTypeService: () => ({ filterEligibleHosts }),
}));

import { toPublicEventResponse } from "./publicEventResponse";

const event = (teamId: number | null) => ({
  teamId,
  owner: null,
  team: null,
  subsetOfHosts: [
    { user: { id: 1, username: "ana", metadata: { stripeCustomerId: "cus_secret" } } },
    { user: { id: 2, username: "bo", metadata: null } },
  ],
  subsetOfUsers: [{ username: "ana" }, { username: "bo" }],
});

describe("toPublicEventResponse", () => {
  beforeEach(() => {
    filterEligibleHosts.mockReset();
  });

  it("does not query the company for an event without a team", async () => {
    const result = await toPublicEventResponse(event(null));

    expect(filterEligibleHosts).not.toHaveBeenCalled();
    expect(result.subsetOfHosts).toHaveLength(2);
    expect(JSON.stringify(result)).not.toContain("cus_secret");
  });

  it("drops hosts the company service rejects", async () => {
    filterEligibleHosts.mockImplementation(async (_teamId: number, hosts: { user: { id: number } }[]) =>
      hosts.filter((host) => host.user.id === 1)
    );

    const result = await toPublicEventResponse(event(7));

    expect(filterEligibleHosts).toHaveBeenCalledWith(7, expect.any(Array));
    expect(result.subsetOfHosts.map((host) => host.user.id)).toEqual([1]);
    expect(result.subsetOfUsers).toEqual([{ username: "ana" }]);
    expect(JSON.stringify(result)).not.toContain("cus_secret");
  });

  it("keeps every host of a team that is not the company", async () => {
    filterEligibleHosts.mockImplementation(async (_teamId: number, hosts: unknown[]) => hosts);

    const result = await toPublicEventResponse(event(8));

    expect(result.subsetOfHosts).toHaveLength(2);
    expect(result.subsetOfUsers).toHaveLength(2);
  });
});
