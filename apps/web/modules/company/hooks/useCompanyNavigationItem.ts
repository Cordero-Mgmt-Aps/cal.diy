import { trpc } from "@calcom/trpc/react";
import { useMemo } from "react";
import type { NavigationItemType } from "../../shell/navigation/NavigationItem";

export function useCompanyNavigationItem(): NavigationItemType | null {
  const { data } = trpc.viewer.company.myCompany.useQuery(undefined, { staleTime: 60_000 });
  const slug = data?.slug;

  return useMemo(
    () =>
      slug
        ? { name: "company", href: `/team/${slug}`, icon: "building", moreOnMobile: true, target: "_blank" }
        : null,
    [slug]
  );
}
