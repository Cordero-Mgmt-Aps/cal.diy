import type {
  CompanyDto,
  CompanyUserSearchResultDto,
  CompanyWithMembersDto,
} from "@calcom/lib/dto/CompanyDto";
import type { PrismaClient } from "@calcom/prisma";
import { MembershipRole, type UserPermissionRole } from "@calcom/prisma/enums";

const companySelect = {
  id: true,
  name: true,
  slug: true,
  logoUrl: true,
  brandColor: true,
  darkBrandColor: true,
} as const;

type CompanyRow = {
  id: number;
  name: string;
  slug: string | null;
  logoUrl: string | null;
  brandColor: string | null;
  darkBrandColor: string | null;
};

const toCompanyDto = (row: CompanyRow): CompanyDto => ({
  id: row.id,
  name: row.name,
  slug: row.slug ?? "",
  logoUrl: row.logoUrl,
  brandColor: row.brandColor,
  darkBrandColor: row.darkBrandColor,
});

export type CompanyPublicPageRow = Omit<CompanyDto, "id"> & {
  members: {
    showOnCompanyPage: boolean;
    user: { name: string | null; username: string | null; avatarUrl: string | null; locked: boolean };
  }[];
};

export type CompanyMemberUserStateRow = {
  membershipId: number;
  userId: number;
  showOnCompanyPage: boolean;
  user: { name: string | null; username: string | null; avatarUrl: string | null; locked: boolean };
};

export type CompanyUpdateData = Partial<{
  name: string;
  slug: string;
  logoUrl: string | null;
  brandColor: string | null;
  darkBrandColor: string | null;
}>;

export class CompanyRepository {
  constructor(private prismaClient: PrismaClient) {}

  async findFirst(): Promise<CompanyDto | null> {
    const team = await this.prismaClient.team.findFirst({
      where: { isCompany: true },
      select: companySelect,
    });
    return team ? toCompanyDto(team) : null;
  }

  async findFirstIncludeMembers(): Promise<CompanyWithMembersDto | null> {
    const team = await this.prismaClient.team.findFirst({
      where: { isCompany: true },
      select: {
        ...companySelect,
        members: {
          select: {
            showOnCompanyPage: true,
            user: {
              select: {
                id: true,
                name: true,
                username: true,
                email: true,
                avatarUrl: true,
                locked: true,
              },
            },
          },
        },
      },
    });
    if (!team) return null;

    return {
      ...toCompanyDto(team),
      members: team.members.map((member) => ({
        userId: member.user.id,
        name: member.user.name,
        username: member.user.username,
        email: member.user.email,
        avatarUrl: member.user.avatarUrl,
        locked: member.user.locked,
        showOnCompanyPage: member.showOnCompanyPage,
      })),
    };
  }

  async findBySlugIncludeMembers(slug: string): Promise<CompanyPublicPageRow | null> {
    const team = await this.prismaClient.team.findFirst({
      where: { isCompany: true, slug },
      select: {
        name: true,
        slug: true,
        logoUrl: true,
        brandColor: true,
        darkBrandColor: true,
        members: {
          where: { accepted: true },
          select: {
            showOnCompanyPage: true,
            user: {
              select: {
                name: true,
                username: true,
                avatarUrl: true,
                locked: true,
              },
            },
          },
        },
      },
    });
    if (!team) return null;

    return {
      name: team.name,
      slug: team.slug ?? "",
      logoUrl: team.logoUrl,
      brandColor: team.brandColor,
      darkBrandColor: team.darkBrandColor,
      members: team.members,
    };
  }

  async create({ name, slug }: { name: string; slug: string }): Promise<CompanyDto> {
    const team = await this.prismaClient.team.create({
      data: { name, slug, isCompany: true },
      select: companySelect,
    });
    return toCompanyDto(team);
  }

  async update(id: number, data: CompanyUpdateData): Promise<CompanyDto> {
    const team = await this.prismaClient.team.update({
      where: { id },
      data,
      select: companySelect,
    });
    return toCompanyDto(team);
  }

  async addMember({ teamId, userId }: { teamId: number; userId: number }): Promise<void> {
    await this.prismaClient.membership.createMany({
      data: [
        {
          teamId,
          userId,
          role: MembershipRole.MEMBER,
          accepted: true,
          showOnCompanyPage: true,
        },
      ],
      skipDuplicates: true,
    });
  }

  async findUserLocked(userId: number): Promise<boolean | null> {
    const user = await this.prismaClient.user.findUnique({
      where: { id: userId },
      select: { locked: true },
    });
    return user ? user.locked : null;
  }

  async removeMember({ teamId, userId }: { teamId: number; userId: number }): Promise<void> {
    await this.prismaClient.$transaction([
      this.prismaClient.host.deleteMany({ where: { userId, eventType: { teamId } } }),
      this.prismaClient.membership.deleteMany({ where: { teamId, userId } }),
    ]);
  }

  async findMembersIncludeUserState(teamId: number): Promise<CompanyMemberUserStateRow[]> {
    const memberships = await this.prismaClient.membership.findMany({
      where: { teamId, accepted: true },
      select: {
        id: true,
        userId: true,
        showOnCompanyPage: true,
        user: { select: { name: true, username: true, avatarUrl: true, locked: true } },
      },
    });
    return memberships.map(({ id, ...rest }) => ({ membershipId: id, ...rest }));
  }

  async findUserRole(userId: number): Promise<UserPermissionRole | null> {
    const user = await this.prismaClient.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    return user ? user.role : null;
  }

  async updateMemberVisibility({
    teamId,
    userId,
    showOnCompanyPage,
  }: {
    teamId: number;
    userId: number;
    showOnCompanyPage: boolean;
  }): Promise<number> {
    const { count } = await this.prismaClient.membership.updateMany({
      where: { teamId, userId },
      data: { showOnCompanyPage },
    });
    return count;
  }

  async findUsersNotInTeam({
    teamId,
    search,
    take,
  }: {
    teamId: number;
    search: string;
    take: number;
  }): Promise<CompanyUserSearchResultDto[]> {
    return this.prismaClient.user.findMany({
      where: {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { username: { contains: search, mode: "insensitive" } },
        ],
        locked: false,
        teams: { none: { teamId } },
      },
      select: { id: true, name: true, username: true, email: true, avatarUrl: true },
      orderBy: { name: "asc" },
      take,
    });
  }

  async findSlugByMemberUserId(userId: number): Promise<string | null> {
    const membership = await this.prismaClient.membership.findFirst({
      where: { userId, team: { isCompany: true } },
      select: { team: { select: { slug: true } } },
    });
    return membership?.team.slug ?? null;
  }
}
