import { COMPANY_EVENT_LOCATION_TYPES } from "./companyEventSchemas";

export const isEligibleCompanyHost = (m: {
  showOnCompanyPage: boolean;
  user: { locked: boolean; username: string | null };
}): boolean => m.showOnCompanyPage && !m.user.locked && !!m.user.username;

export const isAllowedCompanyEventLocationType = (type: string): boolean =>
  (COMPANY_EVENT_LOCATION_TYPES as readonly string[]).includes(type);
