import { getCompanyEventTypeService } from "@calcom/features/company/di/CompanyEventTypeService.container";
import { getCompanyService } from "@calcom/features/company/di/CompanyService.container";
import { _generateMetadata } from "app/_utils";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import CompanyPublicView from "../../../../modules/company/views/company-public-view";

export const dynamic = "force-dynamic";

const getPage = cache((slug: string) => getCompanyService().getPublicPage(slug));

const getEvents = cache((slug: string) => getCompanyEventTypeService().getPublicEvents(slug));

type CompanyPageProps = { params: Promise<{ slug: string }> };

const decodeSlug = (slug: string) => {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
};

export const generateMetadata = async ({ params }: CompanyPageProps): Promise<Metadata> => {
  const slug = decodeSlug((await params).slug);
  const company = await getPage(slug);
  if (!company) return {};

  const metadata = await _generateMetadata(
    () => company.name,
    (t) => t("company_page_meta_description", { companyName: company.name }),
    false,
    undefined,
    `/team/${slug}`
  );

  return { ...metadata, robots: { index: false, follow: false } };
};

const Page = async ({ params }: CompanyPageProps) => {
  const slug = decodeSlug((await params).slug);
  const company = await getPage(slug);
  if (!company) notFound();
  const events = await getEvents(slug);

  return <CompanyPublicView company={company} events={events} />;
};

export default Page;
