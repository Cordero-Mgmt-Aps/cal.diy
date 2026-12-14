import { getCompanyEventTypeService } from "@calcom/features/company/di/CompanyEventTypeService.container";
import { sanitizePublicEvent } from "./sanitizePublicEvent";

type HostEntry = { user: { id: number } };

type PublicEventInput = {
  teamId?: number | null;
  subsetOfHosts?: HostEntry[];
  hosts?: HostEntry[];
};

/**
 * Prepares the public event for any caller: private metadata is removed and, for the company team,
 * hidden or locked members are left out. Events without a team never reach the company check.
 */
export async function toPublicEventResponse<
  T extends PublicEventInput & Parameters<typeof sanitizePublicEvent>[0],
>(event: T): Promise<T> {
  const teamId = event.teamId ?? null;
  if (teamId === null) return sanitizePublicEvent(event);

  const hosts = event.subsetOfHosts ?? event.hosts ?? [];
  const eligibleHosts = await getCompanyEventTypeService().filterEligibleHosts(teamId, hosts);
  if (eligibleHosts.length === hosts.length) return sanitizePublicEvent(event);

  return sanitizePublicEvent(event, new Set(eligibleHosts.map((host) => host.user.id)));
}
