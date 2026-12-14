import { getCompanyEventTypeService } from "@calcom/features/company/di/CompanyEventTypeService.container";
import { sanitizePublicEvent } from "./sanitizePublicEvent";

type PublicEventInput = {
  teamId?: number | null;
};

/**
 * Prepares the public event for any caller: private data is removed and, for the company team, only
 * eligible members are kept, whatever the event's host list holds. Events without a team, and teams that
 * are not the company, never query the members.
 */
export async function toPublicEventResponse<
  T extends PublicEventInput & Parameters<typeof sanitizePublicEvent>[0],
>(event: T): Promise<T> {
  const teamId = event.teamId ?? null;
  if (teamId === null) return sanitizePublicEvent(event);

  const eligible = await getCompanyEventTypeService().getEligibleMemberIdentities(teamId);
  if (!eligible) return sanitizePublicEvent(event);

  return sanitizePublicEvent(event, {
    userIds: new Set(eligible.userIds),
    usernames: new Set(eligible.usernames),
  });
}
