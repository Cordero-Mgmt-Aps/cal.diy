type UserLike = object;

type PublicEventShape = {
  owner?: UserLike | null;
  team?: object | null;
  subsetOfHosts?: { user: UserLike & { id: number } }[];
  hosts?: { user: UserLike & { id: number } }[];
  subsetOfUsers?: (UserLike & { username?: string | null })[];
  users?: (UserLike & { username?: string | null })[];
};

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

// A profile carries the organization row, whose metadata can hold subscription ids.
const stripProfile = <P extends object>(profile: P): P => {
  if (!("organization" in profile)) return profile;
  const organization = profile.organization;
  if (!isObject(organization) || !("metadata" in organization)) return profile;
  return { ...profile, organization: { ...organization, metadata: {} } };
};

// User metadata can hold a pending new email address, a Stripe customer id and conferencing links.
const stripUser = <U extends object>(user: U): U => {
  const copy = { ...user };
  if ("metadata" in copy) copy.metadata = null;
  if ("profile" in copy && isObject(copy.profile)) copy.profile = stripProfile(copy.profile);
  return copy;
};

const stripTeam = <T extends object>(team: T): T => {
  const copy = { ...team };
  if ("metadata" in copy) copy.metadata = null;
  return copy;
};

/**
 * Removes private data from the public event before it leaves the API. The event-level metadata is kept
 * because the booker reads it. With eligibleUserIds, hosts outside the set are dropped, together with
 * the users derived from them.
 */
export function sanitizePublicEvent<T extends PublicEventShape>(
  event: T,
  eligibleUserIds?: ReadonlySet<number>
): T {
  const patch: PublicEventShape = {};

  if (event.owner) patch.owner = stripUser(event.owner);
  if (event.team) patch.team = stripTeam(event.team);

  const visibleHosts = (hosts: NonNullable<PublicEventShape["hosts"]>) =>
    (eligibleUserIds ? hosts.filter((host) => eligibleUserIds.has(host.user.id)) : hosts).map((host) => ({
      ...host,
      user: stripUser(host.user),
    }));

  if (event.subsetOfHosts) patch.subsetOfHosts = visibleHosts(event.subsetOfHosts);
  if (event.hosts) patch.hosts = visibleHosts(event.hosts);

  if (eligibleUserIds) {
    const keptUsernames = new Set<string>();
    for (const host of patch.subsetOfHosts ?? patch.hosts ?? []) {
      if ("username" in host.user && typeof host.user.username === "string") {
        keptUsernames.add(host.user.username);
      }
    }
    const visibleUsers = (users: NonNullable<PublicEventShape["users"]>) =>
      users.filter((user) => !!user.username && keptUsernames.has(user.username));
    if (event.subsetOfUsers) patch.subsetOfUsers = visibleUsers(event.subsetOfUsers);
    if (event.users) patch.users = visibleUsers(event.users);
  }

  if (event.subsetOfUsers) {
    patch.subsetOfUsers = (patch.subsetOfUsers ?? event.subsetOfUsers).map(stripUser);
  }
  if (event.users) patch.users = (patch.users ?? event.users).map(stripUser);

  return { ...event, ...patch };
}
