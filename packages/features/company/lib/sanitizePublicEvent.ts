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

const HOST_USER_KEYS = [
  "id",
  "name",
  "username",
  "avatarUrl",
  "weekStart",
  "brandColor",
  "darkBrandColor",
  "nonProfileUsername",
] as const;

const LISTED_USER_KEYS = [
  "username",
  "name",
  "avatarUrl",
  "weekStart",
  "brandColor",
  "darkBrandColor",
  "organizationId",
  "bookerUrl",
] as const;

// Kept as keys with a null value so the response type the clients infer does not change.
const NULLED_USER_KEYS = ["metadata", "theme", "defaultScheduleId"] as const;

// The organization select carries no metadata, but it is rebuilt field by field so a wider select cannot leak.
const projectOrganization = (organization: unknown): unknown => {
  if (!isObject(organization)) return organization;
  const source = new Map(Object.entries(organization));
  const settings = source.get("organizationSettings");
  return {
    id: source.get("id"),
    name: source.get("name"),
    slug: source.get("slug"),
    bannerUrl: source.get("bannerUrl"),
    organizationSettings: isObject(settings)
      ? {
          disableAutofillOnBookingPage: new Map(Object.entries(settings)).get("disableAutofillOnBookingPage"),
        }
      : settings,
  };
};

// Allowlist: a field added to the user select later stays private until it is listed here.
const projectUser = <U extends object>(user: U, keep: readonly string[]): U => {
  const source = new Map(Object.entries(user));
  const projected: Record<string, unknown> = {};
  for (const key of keep) {
    if (source.has(key)) projected[key] = source.get(key);
  }
  for (const key of NULLED_USER_KEYS) {
    if (source.has(key)) projected[key] = null;
  }
  const profile = source.get("profile");
  if (isObject(profile)) projected.profile = stripProfile(profile);
  else if (source.has("profile")) projected.profile = profile;
  if (source.has("organization")) projected.organization = projectOrganization(source.get("organization"));
  // The projection keeps the same keys as the input type, only with narrower values.
  return projected as unknown as U;
};

const stripTeam = <T extends object>(team: T): T => {
  const copy = { ...team };
  if ("metadata" in copy) copy.metadata = null;
  return copy;
};

export type EligibleCompanyMembers = {
  userIds: ReadonlySet<number>;
  usernames: ReadonlySet<string>;
};

/**
 * Removes private data from the public event before it leaves the API. The event-level metadata is kept
 * because the booker reads it. With eligible, hosts and users outside the set are dropped.
 */
export function sanitizePublicEvent<T extends PublicEventShape>(
  event: T,
  eligible?: EligibleCompanyMembers
): T {
  const patch: PublicEventShape = {};

  if (event.owner) patch.owner = projectUser(event.owner, HOST_USER_KEYS);
  if (event.team) patch.team = stripTeam(event.team);

  const visibleHosts = (hosts: NonNullable<PublicEventShape["hosts"]>) =>
    (eligible ? hosts.filter((host) => eligible.userIds.has(host.user.id)) : hosts).map((host) => ({
      ...host,
      user: projectUser(host.user, HOST_USER_KEYS),
    }));

  const visibleUsers = (users: NonNullable<PublicEventShape["users"]>) =>
    (eligible ? users.filter((user) => !!user.username && eligible.usernames.has(user.username)) : users).map(
      (user) => projectUser(user, LISTED_USER_KEYS)
    );

  if (event.subsetOfHosts) patch.subsetOfHosts = visibleHosts(event.subsetOfHosts);
  if (event.hosts) patch.hosts = visibleHosts(event.hosts);
  if (event.subsetOfUsers) patch.subsetOfUsers = visibleUsers(event.subsetOfUsers);
  if (event.users) patch.users = visibleUsers(event.users);

  return { ...event, ...patch };
}
