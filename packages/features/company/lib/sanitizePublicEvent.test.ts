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

  it("keeps only the listed fields of a personal event owner", () => {
    const event = {
      id: 1,
      metadata: { a: 1 },
      owner: { username: "ana", name: "Ana", metadata: secretMetadata, secretNote: "x", theme: "dark" },
      team: null,
      subsetOfUsers: [{ username: "ana", name: "Ana", secretNote: "x" }],
    };

    const result = sanitizePublicEvent(event);

    expect(result.owner).toStrictEqual({ username: "ana", name: "Ana", metadata: null, theme: null });
    expect(result.subsetOfUsers).toStrictEqual([{ username: "ana", name: "Ana" }]);
    expect(result.metadata).toEqual({ a: 1 });
  });

  it("drops unknown fields from hosts, owner and users", () => {
    const event = {
      ...teamEvent(),
      owner: { ...hostUser(3, "cy"), secretNote: "x" },
      subsetOfHosts: [{ user: { ...hostUser(1, "ana"), secretNote: "x" } }],
      subsetOfUsers: [{ ...publicUser("ana"), secretNote: "x" }],
      users: [{ ...publicUser("ana"), secretNote: "x" }],
    };

    expect(JSON.stringify(sanitizePublicEvent(event))).not.toContain("secretNote");
  });

  it("rebuilds the organization from its known fields", () => {
    const organization = {
      id: 9,
      name: "Acme",
      slug: "acme",
      bannerUrl: null,
      organizationSettings: { disableAutofillOnBookingPage: true, other: "x" },
      metadata: { subscriptionId: "sub_org_secret" },
    };
    const result = sanitizePublicEvent({ ...teamEvent(), owner: { id: 3, name: "Cy", organization } });

    expect(result.owner.organization).toStrictEqual({
      id: 9,
      name: "Acme",
      slug: "acme",
      bannerUrl: null,
      organizationSettings: { disableAutofillOnBookingPage: true },
    });
  });

  it("nulls theme, metadata and the default schedule of a host", () => {
    const user = { ...hostUser(1, "ana"), theme: "dark", defaultScheduleId: 4, brandColor: "#111111" };
    const result = sanitizePublicEvent({ ...teamEvent(), subsetOfHosts: [{ user }] });

    expect(result.subsetOfHosts[0].user).toMatchObject({
      theme: null,
      metadata: null,
      defaultScheduleId: null,
      brandColor: "#111111",
    });
  });

  it("drops hosts and users outside the eligible sets", () => {
    const result = sanitizePublicEvent(teamEvent(), {
      userIds: new Set([1]),
      usernames: new Set(["ana"]),
    });

    expect(result.subsetOfHosts.map((host) => host.user.id)).toEqual([1]);
    expect(result.subsetOfUsers.map((user) => user.username)).toEqual(["ana"]);
    expect(JSON.stringify(result)).not.toContain("bo");
  });

  it("returns no users when nobody is eligible, whatever the host list holds", () => {
    const result = sanitizePublicEvent(
      { ...teamEvent(), subsetOfHosts: [] },
      { userIds: new Set(), usernames: new Set() }
    );

    expect(result.subsetOfUsers).toEqual([]);
  });
});
