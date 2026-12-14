import { getPaymentAppData } from "@calcom/app-store/_utils/payments/getPaymentAppData";
import type { CompanyEventTypeRepository } from "@calcom/features/company/repositories/CompanyEventTypeRepository";
import type { CompanyRepository } from "@calcom/features/company/repositories/CompanyRepository";
import type { CompanyDto } from "@calcom/lib/dto/CompanyDto";
import type {
  CompanyEventBookingPageDto,
  CompanyEventMemberOptionDto,
  CompanyEventsAdminDto,
  CompanyPublicEventDto,
} from "@calcom/lib/dto/CompanyEventTypeDto";
import { ErrorWithCode } from "@calcom/lib/errors";
import { markdownToSafeHTML } from "@calcom/lib/markdownToSafeHTML";
import { SchedulingType } from "@calcom/prisma/enums";
import { EventTypeMetaDataSchema } from "@calcom/prisma/zod-utils";
import { z } from "zod";
import {
  type CreateCompanyEventInput,
  isHttpUrl,
  type SetCompanyEventHostsInput,
} from "../lib/companyEventSchemas";
import { isAllowedCompanyEventLocationType, isEligibleCompanyHost } from "../lib/companyHostEligibility";
import { compareByDisplayName } from "./CompanyService";

const locationsSchema = z.array(z.object({ type: z.string() }).passthrough());
const priceSchema = z.number().nullish();

const isPresent = (value: unknown): boolean => value !== undefined;
const isNonEmptyArray = (value: unknown): boolean => Array.isArray(value) && value.length > 0;

export interface ICompanyEventTypeServiceDeps {
  companyRepository: CompanyRepository;
  companyEventTypeRepository: CompanyEventTypeRepository;
}

export class CompanyEventTypeService {
  constructor(private deps: ICompanyEventTypeServiceDeps) {}

  async listForAdmin(): Promise<CompanyEventsAdminDto | null> {
    const company = await this.deps.companyRepository.findFirst();
    if (!company) return null;

    const [eligibleMembers, events] = await Promise.all([
      this.getEligibleMembers(company.id),
      this.deps.companyEventTypeRepository.findManyByTeamIdIncludeHosts(company.id),
    ]);
    const eligibleUserIds = new Set(eligibleMembers.map((m) => m.userId));

    const members: CompanyEventMemberOptionDto[] = eligibleMembers
      .map(({ userId, user }) => ({
        userId,
        name: user.name,
        username: user.username ?? "",
        avatarUrl: user.avatarUrl,
      }))
      .sort(compareByDisplayName);

    return {
      events: events.map((event) => ({
        id: event.id,
        title: event.title,
        slug: event.slug,
        length: event.length,
        hidden: event.hidden,
        hostUserIds: event.hosts.map((h) => h.userId).filter((id) => eligibleUserIds.has(id)),
      })),
      eligibleMembers: members,
    };
  }

  async createEvent(input: CreateCompanyEventInput): Promise<{ id: number; slug: string }> {
    const company = await this.requireCompany();

    const existing = await this.deps.companyEventTypeRepository.findByTeamIdAndSlug({
      teamId: company.id,
      slug: input.slug,
    });
    if (existing) throw ErrorWithCode.Factory.BadRequest("company_event_slug_taken");

    const created = await this.deps.companyEventTypeRepository.create({
      teamId: company.id,
      title: input.title,
      slug: input.slug,
      length: input.length,
      locations: [input.location],
    });
    return { id: created.id, slug: created.slug };
  }

  async setHosts({ eventTypeId, userIds }: SetCompanyEventHostsInput): Promise<void> {
    const company = await this.requireCompany();
    await this.requireCompanyEvent(eventTypeId, company.id);

    const membersByUserId = new Map(
      (await this.getEligibleMembers(company.id)).map((m) => [m.userId, m] as const)
    );
    const hosts: { userId: number; memberId: number }[] = [];
    for (const userId of Array.from(new Set(userIds))) {
      const member = membersByUserId.get(userId);
      if (!member) throw ErrorWithCode.Factory.BadRequest("company_event_host_not_eligible");
      hosts.push({ userId, memberId: member.membershipId });
    }

    await this.deps.companyEventTypeRepository.replaceHosts({ eventTypeId, hosts });
  }

  async deleteEvent(eventTypeId: number): Promise<void> {
    const company = await this.requireCompany();
    await this.requireCompanyEvent(eventTypeId, company.id);
    const count = await this.deps.companyEventTypeRepository.deleteByIdAndTeamId({
      id: eventTypeId,
      teamId: company.id,
    });
    if (count === 0) throw ErrorWithCode.Factory.NotFound("company_event_not_found");
  }

  async getPublicEvents(companySlug: string): Promise<CompanyPublicEventDto[]> {
    const company = await this.findCompanyBySlug(companySlug);
    if (!company) return [];

    const [eligibleMembers, events] = await Promise.all([
      this.getEligibleMembers(company.id),
      this.deps.companyEventTypeRepository.findManyByTeamIdIncludeHosts(company.id),
    ]);
    const eligibleUserIds = new Set(eligibleMembers.map((m) => m.userId));

    return events
      .filter((event) => !event.hidden && event.hosts.some((h) => eligibleUserIds.has(h.userId)))
      .map((event) => ({
        slug: event.slug,
        title: event.title,
        length: event.length,
        descriptionHtml: event.description ? markdownToSafeHTML(event.description) : null,
      }));
  }

  async getBookingPage(companySlug: string, eventSlug: string): Promise<CompanyEventBookingPageDto | null> {
    const company = await this.findCompanyBySlug(companySlug);
    if (!company) return null;

    const events = await this.deps.companyEventTypeRepository.findManyByTeamIdIncludeHosts(company.id);
    const event = events.find((e) => e.slug === eventSlug);
    if (!event) return null;

    const eligibleMembers = await this.getEligibleMembers(company.id);
    const hostUserIds = new Set(event.hosts.map((h) => h.userId));
    const eligibleHosts: CompanyEventBookingPageDto["eligibleHosts"] = [];
    for (const { userId, user } of eligibleMembers) {
      if (hostUserIds.has(userId) && user.username) eligibleHosts.push({ userId, username: user.username });
    }
    if (eligibleHosts.length === 0) return null;

    return { companySlug: company.slug, eventSlug: event.slug, eligibleHosts };
  }

  async findEventTypeIdBySlugs({
    companySlug,
    eventSlug,
  }: {
    companySlug: string;
    eventSlug: string;
  }): Promise<number | null> {
    const event = await this.deps.companyEventTypeRepository.findIdByTeamSlugAndSlug({
      teamSlug: companySlug,
      slug: eventSlug,
    });
    return event ? event.id : null;
  }

  async filterEligibleHosts<T extends { user: { id: number } }>(
    teamId: number | null,
    hosts: T[]
  ): Promise<T[]> {
    if (teamId === null) return hosts;

    const company = await this.deps.companyRepository.findFirst();
    if (!company || company.id !== teamId) return hosts;

    const eligibleUserIds = new Set((await this.getEligibleMembers(company.id)).map((m) => m.userId));
    return hosts.filter((host) => eligibleUserIds.has(host.user.id));
  }

  async getEligibleMemberIdentities(
    teamId: number
  ): Promise<{ userIds: number[]; usernames: string[] } | null> {
    if (!(await this.isCompanyTeam(teamId))) return null;

    const members = await this.getEligibleMembers(teamId);
    const usernames: string[] = [];
    for (const { user } of members) {
      if (user.username) usernames.push(user.username);
    }
    return { userIds: members.map((m) => m.userId), usernames };
  }

  async isCompanyTeam(teamId: number): Promise<boolean> {
    const company = await this.deps.companyRepository.findFirst();
    return company?.id === teamId;
  }

  async isCompanyEventType(eventTypeId: number): Promise<boolean> {
    const event = await this.deps.companyEventTypeRepository.findByIdIncludeTeam(eventTypeId);
    return event?.team?.isCompany === true;
  }

  async assertUpdateAllowed(input: { id: number } & Record<string, unknown>): Promise<void> {
    if (!(await this.isCompanyEventType(input.id))) return;

    const locations = locationsSchema.safeParse(input.locations);
    if (Array.isArray(input.locations)) {
      if (
        !locations.success ||
        locations.data.some(
          (l) => !isAllowedCompanyEventLocationType(l.type) || (l.type === "link" && !isHttpUrl(l.link))
        )
      ) {
        throw ErrorWithCode.Factory.BadRequest("company_event_location_not_allowed");
      }
    }

    if (this.hasPayments(input)) {
      throw ErrorWithCode.Factory.BadRequest("company_event_payments_not_allowed");
    }

    if (this.hasRestrictedSetting(input)) {
      throw ErrorWithCode.Factory.BadRequest("company_event_setting_not_allowed");
    }
  }

  private hasPayments(input: Record<string, unknown>): boolean {
    const price = priceSchema.safeParse(input.price);
    if (!price.success || (price.data ?? 0) > 0) return true;

    if (input.metadata === undefined || input.metadata === null) return false;
    const metadata = EventTypeMetaDataSchema.safeParse(input.metadata);
    if (!metadata.success) return true;

    return getPaymentAppData({ price: 0, currency: "usd", metadata: metadata.data }).enabled;
  }

  private hasRestrictedSetting(input: Record<string, unknown>): boolean {
    return (
      (isPresent(input.schedulingType) && input.schedulingType !== SchedulingType.ROUND_ROBIN) ||
      isPresent(input.hosts) ||
      isPresent(input.hostGroups) ||
      isNonEmptyArray(input.children) ||
      isNonEmptyArray(input.users) ||
      input.assignAllTeamMembers === true ||
      input.assignRRMembersUsingSegment === true ||
      input.isRRWeightsEnabled === true ||
      input.enablePerHostLocations === true ||
      (input.schedule !== null && input.schedule !== undefined) ||
      (input.restrictionScheduleId !== null && input.restrictionScheduleId !== undefined) ||
      !!input.destinationCalendar
    );
  }

  private async getEligibleMembers(teamId: number) {
    const members = await this.deps.companyRepository.findMembersIncludeUserState(teamId);
    return members.filter(isEligibleCompanyHost);
  }

  private async findCompanyBySlug(slug: string): Promise<CompanyDto | null> {
    const company = await this.deps.companyRepository.findFirst();
    return company && company.slug === slug ? company : null;
  }

  private async requireCompany(): Promise<CompanyDto> {
    const company = await this.deps.companyRepository.findFirst();
    if (!company) throw ErrorWithCode.Factory.NotFound("company_not_found");
    return company;
  }

  private async requireCompanyEvent(eventTypeId: number, companyId: number): Promise<void> {
    const event = await this.deps.companyEventTypeRepository.findByIdIncludeTeam(eventTypeId);
    if (!event || event.teamId !== companyId) throw ErrorWithCode.Factory.NotFound("company_event_not_found");
  }
}
