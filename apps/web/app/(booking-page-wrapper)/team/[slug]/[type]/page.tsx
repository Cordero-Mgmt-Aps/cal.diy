import { getServerSession } from "@calcom/features/auth/lib/getServerSession";
import { getBookingForReschedule, getMultipleDurationValue } from "@calcom/features/bookings/lib/get-booking";
import { getCompanyEventTypeService } from "@calcom/features/company/di/CompanyEventTypeService.container";
import { EventRepository } from "@calcom/features/eventtypes/repositories/EventRepository";
import { getHideBranding } from "@calcom/features/profile/lib/hideBranding";
import type { UserProfile } from "@calcom/types/UserProfile";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import type { PageProps as _PageProps } from "app/_types";
import { _generateMetadata } from "app/_utils";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import CompanyEventBookingView from "../../../../../modules/company/views/company-event-booking-view";

export const dynamic = "force-dynamic";

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

const firstValue = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

type PublicEventData = NonNullable<Awaited<ReturnType<typeof EventRepository.getPublicEvent>>>;
type HostUser = PublicEventData["subsetOfHosts"][number]["user"];

// The page is public and everything below is serialized to the browser, so organization metadata is dropped.
const toClientProfile = (profile: UserProfile): UserProfile =>
  profile.organization ? { ...profile, organization: { ...profile.organization, metadata: {} } } : profile;

// Allowlist of what the Booker renders or reads; the rest of the user row is blanked, never forwarded.
const toClientUser = (user: HostUser): HostUser => ({
  id: user.id,
  name: user.name,
  username: user.username,
  avatarUrl: user.avatarUrl,
  weekStart: user.weekStart,
  brandColor: user.brandColor,
  darkBrandColor: user.darkBrandColor,
  nonProfileUsername: user.nonProfileUsername,
  profile: toClientProfile(user.profile),
  theme: null,
  metadata: null,
  defaultScheduleId: null,
  organization: null,
});

const getBookingPage = cache((slug: string, type: string) =>
  getCompanyEventTypeService().getBookingPage(slug, type)
);

const getEventData = cache(async (slug: string, type: string, userId: number | undefined) => {
  const page = await getBookingPage(slug, type);
  if (!page) return null;

  const eventData = await EventRepository.getPublicEvent(
    { username: slug, eventSlug: type, isTeamEvent: true, org: null, fromRedirectOfNonOrgLink: false },
    userId
  );
  if (!eventData) return null;

  const eligibleUsernames = new Set(page.eligibleHosts.map((host) => host.username));
  const eligibleUserIds = new Set(page.eligibleHosts.map((host) => host.userId));

  // Object.assign keeps the union type of the public event, which a spread would widen.
  return Object.assign(eventData, {
    subsetOfUsers: eventData.subsetOfUsers
      .filter((user) => !!user.username && eligibleUsernames.has(user.username))
      .map((user) => ({ ...user, profile: toClientProfile(user.profile) })),
    subsetOfHosts: eventData.subsetOfHosts
      .filter((host) => eligibleUserIds.has(host.user.id))
      .map((host) => ({ user: toClientUser(host.user) })),
    owner: eventData.owner ? toClientUser(eventData.owner) : null,
    team: eventData.team ? { ...eventData.team, metadata: null } : null,
  });
});

const getSessionUserId = async () => {
  const session = await getServerSession({ req: buildLegacyRequest(await headers(), await cookies()) });
  return session?.user?.id;
};

export const generateMetadata = async ({ params }: _PageProps): Promise<Metadata> => {
  const { slug: rawSlug, type: rawType } = await params;
  const slug = decode(rawSlug as string);
  const type = decode(rawType as string);
  const eventData = await getEventData(slug, type, await getSessionUserId());
  if (!eventData) return {};

  const metadata = await _generateMetadata(
    () => `${eventData.title} | ${eventData.profile.name}`,
    () => eventData.title,
    false,
    undefined,
    `/team/${slug}/${type}`
  );

  return { ...metadata, robots: { index: false, follow: false } };
};

const Page = async ({ params, searchParams }: _PageProps) => {
  const { slug: rawSlug, type: rawType } = await params;
  const slug = decode(rawSlug as string);
  const type = decode(rawType as string);

  const page = await getBookingPage(slug, type);
  if (!page) notFound();

  const userId = await getSessionUserId();
  const query = await searchParams;
  const rescheduleUid = firstValue(query?.rescheduleUid);

  const booking = rescheduleUid ? await getBookingForReschedule(rescheduleUid, userId) : null;

  const eventData = await getEventData(slug, type, userId);
  if (!eventData) notFound();

  const isBrandingHidden = eventData.teamId ? await getHideBranding({ teamId: eventData.teamId }) : false;

  return (
    <CompanyEventBookingView
      eventData={eventData}
      user={slug}
      slug={type}
      booking={booking}
      isBrandingHidden={isBrandingHidden}
      isTeamEvent
      entity={eventData.entity}
      duration={getMultipleDurationValue(
        eventData.metadata?.multipleDuration,
        firstValue(query?.duration),
        eventData.length
      )}
      durationConfig={eventData.metadata?.multipleDuration ?? []}
      useApiV2={false}
    />
  );
};

export default Page;
