import type {
  CompanyRepository,
  CompanyUpdateData,
} from "@calcom/features/company/repositories/CompanyRepository";
import type {
  CompanyDto,
  CompanyMemberDto,
  CompanyPublicMemberDto,
  CompanyPublicPageDto,
  CompanyUserSearchResultDto,
  CompanyWithMembersDto,
} from "@calcom/lib/dto/CompanyDto";
import { ErrorWithCode } from "@calcom/lib/errors";
import { uploadLogo } from "@calcom/lib/server/avatar";
import { resizeBase64Image } from "@calcom/lib/server/resizeBase64Image";
import { UserPermissionRole } from "@calcom/prisma/enums";
import type { CreateCompanyInput, UpdateCompanyInput } from "../lib/companySchemas";
import { MAX_LOGO_DATA_URL_LENGTH } from "../lib/companySchemas";

const SEARCH_RESULTS_LIMIT = 10;
const LOGO_DATA_URL_PREFIXES = [
  "data:image/png;base64,",
  "data:image/jpeg;base64,",
  "data:image/jpg;base64,",
];

const sortKey = (member: { name: string | null; username: string | null }) =>
  member.name?.trim() || member.username || "";

export const compareByDisplayName = (
  a: { name: string | null; username: string | null },
  b: { name: string | null; username: string | null }
) => sortKey(a).localeCompare(sortKey(b), undefined, { sensitivity: "base" });

export interface ICompanyServiceDeps {
  companyRepository: CompanyRepository;
}

export class CompanyService {
  constructor(private deps: ICompanyServiceDeps) {}

  async getForAdmin(): Promise<CompanyWithMembersDto | null> {
    const company = await this.deps.companyRepository.findFirstIncludeMembers();
    if (!company) return null;

    const members: CompanyMemberDto[] = [...company.members].sort(compareByDisplayName);
    return { ...company, members };
  }

  async create(input: CreateCompanyInput): Promise<CompanyDto> {
    const existing = await this.deps.companyRepository.findFirst();
    if (existing) throw ErrorWithCode.Factory.BadRequest("company_already_exists");

    return this.deps.companyRepository.create({ name: input.name, slug: input.slug });
  }

  async update(input: UpdateCompanyInput): Promise<CompanyDto> {
    const company = await this.requireCompany();

    const data: CompanyUpdateData = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.slug !== undefined) data.slug = input.slug;
    if (input.brandColor !== undefined) data.brandColor = input.brandColor;
    if (input.darkBrandColor !== undefined) data.darkBrandColor = input.darkBrandColor;

    if (input.logo === null) {
      data.logoUrl = null;
    } else if (input.logo !== undefined) {
      const logo = input.logo;
      if (
        logo.length > MAX_LOGO_DATA_URL_LENGTH ||
        !LOGO_DATA_URL_PREFIXES.some((prefix) => logo.startsWith(prefix))
      ) {
        throw ErrorWithCode.Factory.BadRequest("company_logo_invalid");
      }
      data.logoUrl = await uploadLogo({ teamId: company.id, logo: await resizeBase64Image(logo) });
    }

    return this.deps.companyRepository.update(company.id, data);
  }

  async searchUsers(search: string): Promise<CompanyUserSearchResultDto[]> {
    const company = await this.deps.companyRepository.findFirst();
    if (!company) return [];

    return this.deps.companyRepository.findUsersNotInTeam({
      teamId: company.id,
      search,
      take: SEARCH_RESULTS_LIMIT,
    });
  }

  async addMember(userId: number): Promise<void> {
    const company = await this.requireCompany();
    const isLocked = await this.deps.companyRepository.findUserLocked(userId);
    if (isLocked !== false) throw ErrorWithCode.Factory.NotFound("company_member_not_found");
    await this.deps.companyRepository.addMember({ teamId: company.id, userId });
  }

  async removeMember(userId: number): Promise<void> {
    const company = await this.requireCompany();
    await this.deps.companyRepository.removeMember({ teamId: company.id, userId });
  }

  async setMemberVisibility(userId: number, showOnCompanyPage: boolean): Promise<void> {
    const company = await this.requireCompany();
    const count = await this.deps.companyRepository.updateMemberVisibility({
      teamId: company.id,
      userId,
      showOnCompanyPage,
    });
    if (count === 0) throw ErrorWithCode.Factory.NotFound("company_member_not_found");
  }

  async getPublicPage(slug: string): Promise<CompanyPublicPageDto | null> {
    const company = await this.deps.companyRepository.findBySlugIncludeMembers(slug);
    if (!company) return null;

    const members: CompanyPublicMemberDto[] = [];
    for (const { showOnCompanyPage, user } of company.members) {
      if (!showOnCompanyPage || user.locked || !user.username) continue;
      members.push({ name: user.name, username: user.username, avatarUrl: user.avatarUrl });
    }
    members.sort(compareByDisplayName);

    return {
      name: company.name,
      slug: company.slug,
      logoUrl: company.logoUrl,
      brandColor: company.brandColor,
      darkBrandColor: company.darkBrandColor,
      members,
    };
  }

  async getCompanySlugForMember(userId: number): Promise<{ slug: string } | null> {
    const slug = await this.deps.companyRepository.findSlugByMemberUserId(userId);
    return slug ? { slug } : null;
  }

  async isInstanceAdmin(userId: number): Promise<boolean> {
    return (await this.deps.companyRepository.findUserRole(userId)) === UserPermissionRole.ADMIN;
  }

  private async requireCompany(): Promise<CompanyDto> {
    const company = await this.deps.companyRepository.findFirst();
    if (!company) throw ErrorWithCode.Factory.NotFound("company_not_found");
    return company;
  }
}
