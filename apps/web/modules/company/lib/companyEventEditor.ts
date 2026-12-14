import { COMPANY_EVENT_LOCATION_TYPES } from "@calcom/features/company/lib/companyEventSchemas";
import type { VerticalTabItemProps } from "@calcom/ui/components/navigation";

export const COMPANY_EVENT_HIDDEN_TAB_KEYS = ["team", "instant", "webhooks"] as const;

const hiddenTabSuffixes = COMPANY_EVENT_HIDDEN_TAB_KEYS.map((key) => `tabName=${key}`);

export function filterCompanyEventTabs<T extends Pick<VerticalTabItemProps, "href">>(tabs: T[]): T[] {
  return tabs.filter((tab) => !hiddenTabSuffixes.some((suffix) => tab.href.endsWith(suffix)));
}

const allowedLocationTypes: readonly string[] = COMPANY_EVENT_LOCATION_TYPES;

export function filterCompanyEventLocationOptions<O extends { value: string }, G extends { options: O[] }>(
  groups: G[]
): G[] {
  return groups
    .map((group) => ({
      ...group,
      options: group.options.filter((option) => allowedLocationTypes.includes(option.value)),
    }))
    .filter((group) => group.options.length > 0);
}

export function filterOutPaymentApps<A extends { categories?: readonly string[] | null }>(apps: A[]): A[] {
  return apps.filter((app) => !app.categories?.includes("payment"));
}
