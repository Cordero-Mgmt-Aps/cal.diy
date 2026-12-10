"use client";

import { useBrandColors } from "@calcom/features/bookings/Booker/utils/use-brand-colors";
import { DEFAULT_DARK_BRAND_COLOR, DEFAULT_LIGHT_BRAND_COLOR } from "@calcom/lib/constants";
import { getPlaceholderAvatar } from "@calcom/lib/defaultAvatarImage";
import type { CompanyPublicPageDto } from "@calcom/lib/dto/CompanyDto";
import { getUserAvatarUrl } from "@calcom/lib/getAvatarUrl";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { Avatar } from "@calcom/ui/components/avatar";
import Link from "next/link";

export type CompanyPublicViewProps = { company: CompanyPublicPageDto };

export function CompanyPublicView({ company }: CompanyPublicViewProps) {
  const { t } = useLocale();
  useBrandColors({
    brandColor: company.brandColor ?? DEFAULT_LIGHT_BRAND_COLOR,
    darkBrandColor: company.darkBrandColor ?? DEFAULT_DARK_BRAND_COLOR,
  });

  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <div className="border-subtle bg-default text-default mb-8 overflow-hidden rounded-xl border p-4">
        <Avatar size="lg" imageSrc={getPlaceholderAvatar(company.logoUrl, company.name)} alt={company.name} />
        <h1 className="font-cal text-emphasis mt-4 mb-1 text-xl" data-testid="company-name">
          {company.name}
        </h1>
      </div>

      {company.members.length === 0 ? (
        <p className="text-subtle text-center text-sm" data-testid="company-empty">
          {t("company_page_empty")}
        </p>
      ) : (
        <ul className="border-subtle rounded-md border" data-testid="company-members">
          {company.members.map((member) => (
            <li key={member.username} className="border-subtle border-b last:border-b-0">
              <Link
                href={`/${member.username}`}
                prefetch={false}
                className="bg-default hover:bg-cal-muted flex items-center gap-3 p-4 transition first:rounded-t-md last:rounded-b-md"
                data-testid="company-member-link">
                <Avatar
                  size="mdLg"
                  imageSrc={getUserAvatarUrl({ avatarUrl: member.avatarUrl })}
                  alt={member.name || member.username}
                />
                <span className="text-default text-sm font-semibold">{member.name || member.username}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default CompanyPublicView;
