"use client";

import { useLocale } from "@calcom/lib/hooks/useLocale";
import { trpc } from "@calcom/trpc/react";
import { Button } from "@calcom/ui/components/button";
import { SkeletonText } from "@calcom/ui/components/skeleton";
import { CompanyDetailsForm } from "../components/CompanyDetailsForm";
import { CompanyEventsSection } from "../components/CompanyEventsSection";
import { CompanyMembersSection } from "../components/CompanyMembersSection";
import { CreateCompanyForm } from "../components/CreateCompanyForm";

export default function CompanyAdminView() {
  const { t } = useLocale();
  const { data, isPending } = trpc.viewer.company.get.useQuery();

  if (isPending) {
    return (
      <div className="border-subtle space-y-4 rounded-b-xl border border-t-0 p-6">
        <SkeletonText className="h-8 w-full" />
        <SkeletonText className="h-8 w-full" />
      </div>
    );
  }

  if (!data) {
    return <CreateCompanyForm />;
  }

  return (
    <div className="space-y-6">
      <CompanyDetailsForm company={data} />
      <div className="flex justify-end">
        <Button color="secondary" href={`/team/${data.slug}`} target="_blank" EndIcon="external-link">
          {t("company_view_page")}
        </Button>
      </div>
      <CompanyMembersSection members={data.members} />
      <CompanyEventsSection companySlug={data.slug} />
    </div>
  );
}
