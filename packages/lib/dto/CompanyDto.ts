export type CompanyDto = {
  id: number;
  name: string;
  slug: string;
  logoUrl: string | null;
  brandColor: string | null;
  darkBrandColor: string | null;
};

export type CompanyMemberDto = {
  userId: number;
  name: string | null;
  username: string | null;
  email: string;
  avatarUrl: string | null;
  locked: boolean;
  showOnCompanyPage: boolean;
};

export type CompanyWithMembersDto = CompanyDto & { members: CompanyMemberDto[] };

export type CompanyPublicMemberDto = {
  name: string | null;
  username: string;
  avatarUrl: string | null;
};

export type CompanyPublicPageDto = Omit<CompanyDto, "id"> & { members: CompanyPublicMemberDto[] };

export type CompanyUserSearchResultDto = {
  id: number;
  name: string | null;
  username: string | null;
  email: string;
  avatarUrl: string | null;
};
