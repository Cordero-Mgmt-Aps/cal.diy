import { ErrorWithCode } from "@calcom/lib/errors";
import type { PrismaClient } from "@calcom/prisma";
import { Prisma } from "@calcom/prisma/client";
import { SchedulingType } from "@calcom/prisma/enums";
import type { CompanyEventLocationInput } from "../lib/companyEventSchemas";

const createdEventSelect = {
  id: true,
  title: true,
  slug: true,
  length: true,
  hidden: true,
} as const;

export type CompanyEventTypeListRow = {
  id: number;
  title: string;
  slug: string;
  length: number;
  hidden: boolean;
  description: string | null;
  hosts: { userId: number }[];
};

export type CompanyEventTypeCreatedRow = {
  id: number;
  title: string;
  slug: string;
  length: number;
  hidden: boolean;
};

export class CompanyEventTypeRepository {
  constructor(private prismaClient: PrismaClient) {}

  async findManyByTeamIdIncludeHosts(teamId: number): Promise<CompanyEventTypeListRow[]> {
    return this.prismaClient.eventType.findMany({
      where: { teamId },
      orderBy: [{ position: "desc" }, { id: "asc" }],
      select: {
        id: true,
        title: true,
        slug: true,
        length: true,
        hidden: true,
        description: true,
        hosts: { select: { userId: true } },
      },
    });
  }

  async findByIdIncludeTeam(
    id: number
  ): Promise<{ id: number; teamId: number | null; team: { isCompany: boolean } | null } | null> {
    return this.prismaClient.eventType.findUnique({
      where: { id },
      select: { id: true, teamId: true, team: { select: { isCompany: true } } },
    });
  }

  async findByTeamIdAndSlug({
    teamId,
    slug,
  }: {
    teamId: number;
    slug: string;
  }): Promise<{ id: number; hidden: boolean } | null> {
    return this.prismaClient.eventType.findFirst({
      where: { teamId, slug },
      select: { id: true, hidden: true },
    });
  }

  async findIdByTeamSlugAndSlug({
    teamSlug,
    slug,
  }: {
    teamSlug: string;
    slug: string;
  }): Promise<{ id: number } | null> {
    return this.prismaClient.eventType.findFirst({
      where: { slug, team: { slug: teamSlug, isCompany: true } },
      select: { id: true },
    });
  }

  async create({
    teamId,
    title,
    slug,
    length,
    locations,
  }: {
    teamId: number;
    title: string;
    slug: string;
    length: number;
    locations: CompanyEventLocationInput[];
  }): Promise<CompanyEventTypeCreatedRow> {
    try {
      return await this.prismaClient.eventType.create({
        data: {
          title,
          slug,
          length,
          locations,
          schedulingType: SchedulingType.ROUND_ROBIN,
          assignAllTeamMembers: false,
          team: { connect: { id: teamId } },
        },
        select: createdEventSelect,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw ErrorWithCode.Factory.BadRequest("company_event_slug_taken");
      }
      throw error;
    }
  }

  async deleteByIdAndTeamId({ id, teamId }: { id: number; teamId: number }): Promise<number> {
    const [, { count }] = await this.prismaClient.$transaction([
      this.prismaClient.eventTypeCustomInput.deleteMany({
        where: { eventTypeId: id, eventType: { teamId } },
      }),
      this.prismaClient.eventType.deleteMany({ where: { id, teamId } }),
    ]);
    return count;
  }

  async replaceHosts({
    eventTypeId,
    hosts,
  }: {
    eventTypeId: number;
    hosts: { userId: number; memberId: number }[];
  }): Promise<void> {
    await this.prismaClient.$transaction([
      this.prismaClient.host.deleteMany({
        where: { eventTypeId, userId: { notIn: hosts.map((h) => h.userId) } },
      }),
      this.prismaClient.host.createMany({
        data: hosts.map((h) => ({
          eventTypeId,
          userId: h.userId,
          memberId: h.memberId,
          isFixed: false,
          priority: 2,
          weight: 100,
        })),
        skipDuplicates: true,
      }),
    ]);
  }
}
