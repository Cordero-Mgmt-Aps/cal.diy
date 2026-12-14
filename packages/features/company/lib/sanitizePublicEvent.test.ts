import { describe, expect, it } from "vitest";
import { sanitizePublicEvent } from "./sanitizePublicEvent";

const secretMetadata = {
  emailChangeWaitingForVerification: "new@secret.test",
  stripeCustomerId: "cus_secret",
};

const profile = (orgMetadata: unknown = { subscriptionId: "sub_org_secret" }) => ({
  id: 1,
  organization: { id: 9, slug: "acme", metadata: orgMetadata },
});

const hostUser = (id: number, username: string) => ({
  id,
  username,
  name: username,
  metadata: secretMetadata,
  profile: profile(),
});

const publicUser = (username: string) => ({ username, name: username, profile: profile() });

const teamEvent = () => ({
  id: 5,
  metadata: { multipleDuration: [15, 30] },
  owner: null,
  team: { slug: "acme", name: "Acme", metadata: { subscriptionId: "sub_secret" } },
  subsetOfHosts: [{ user: hostUser(1, "ana") }, { user: hostUser(2, "bo") }],
  subsetOfUsers: [publicUser("ana"), publicUser("bo")],
  hosts: undefined,
  users: undefined,
});

describe("sanitizePublicEvent", () => {
  it("removes user, team and organization secrets from the serialized event", () => {
    const event = { ...teamEvent(), owner: { ...hostUser(3, "cy"), defaultConferencingApp: undefined } };
    const json = JSON.stringify(sanitizePublicEvent(event));

    for (const secret of ["new@secret.test", "cus_secret", "sub_secret", "sub_org_secret"]) {
      expect(json).not.toContain(secret);
    }
  });

  it("keeps the event-level metadata and the user fields the booker reads", () => {
    const result = sanitizePublicEvent(teamEvent());

    expect(result.metadata).toEqual({ multipleDuration: [15, 30] });
    expect(result.subsetOfHosts[0].user.name).toBe("ana");
    expect(result.subsetOfUsers[1].username).toBe("bo");
    expect(result.team.slug).toBe("acme");
  });

  it("sanitizes hosts and users when they are present", () => {
    const event = { ...teamEvent(), hosts: teamEvent().subsetOfHosts, users: [{ ...hostUser(1, "ana") }] };
    const json = JSON.stringify(sanitizePublicEvent(event));

    expect(json).not.toContain("cus_secret");
    expect(json).not.toContain("sub_org_secret");
  });

  it("does not mutate its input", () => {
    const event = teamEvent();
    sanitizePublicEvent(event);

    expect(event.subsetOfHosts[0].user.metadata).toEqual(secretMetadata);
  });

  it("leaves a personal event shape otherwise unchanged", () => {
    const event = {
      id: 1,
      metadata: { a: 1 },
      owner: { username: "ana", name: "Ana", metadata: secretMetadata },
      team: null,
      subsetOfUsers: [{ username: "ana", name: "Ana" }],
    };

    expect(sanitizePublicEvent(event)).toStrictEqual({
      ...event,
      owner: { username: "ana", name: "Ana", metadata: null },
    });
  });

  it("drops hosts outside the eligible set and the users derived from them", () => {
    const result = sanitizePublicEvent(teamEvent(), new Set([1]));

    expect(result.subsetOfHosts.map((host) => host.user.id)).toEqual([1]);
    expect(result.subsetOfUsers.map((user) => user.username)).toEqual(["ana"]);
    expect(JSON.stringify(result)).not.toContain("bo");
  });
});
