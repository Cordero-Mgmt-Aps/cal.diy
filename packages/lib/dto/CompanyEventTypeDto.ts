export type CompanyEventAdminDto = {
  id: number;
  title: string;
  slug: string;
  length: number;
  hidden: boolean;
  hostUserIds: number[];
};

export type CompanyEventMemberOptionDto = {
  userId: number;
  name: string | null;
  username: string;
  avatarUrl: string | null;
};

export type CompanyEventsAdminDto = {
  events: CompanyEventAdminDto[];
  eligibleMembers: CompanyEventMemberOptionDto[];
};

export type CompanyPublicEventDto = {
  slug: string;
  title: string;
  length: number;
  descriptionHtml: string | null;
};

export type CompanyEventBookingPageDto = {
  companySlug: string;
  eventSlug: string;
  eligibleHosts: { userId: number; username: string }[];
};
