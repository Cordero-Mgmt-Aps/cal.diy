import {
  companyEventIdInputSchema,
  createCompanyEventInputSchema,
  setCompanyEventHostsInputSchema,
} from "@calcom/features/company/lib/companyEventSchemas";
import {
  createCompanyInputSchema,
  updateCompanyInputSchema,
} from "@calcom/features/company/lib/companySchemas";
import { ErrorWithCode } from "@calcom/lib/errors";
import { UserPermissionRole } from "@calcom/prisma/enums";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { convertErrorWithCodeToTRPCError } from "../../../lib/toTRPCError";
import baseAuthedProcedure from "../../../procedures/authedProcedure";
import { router } from "../../../trpc";

// On this tRPC version `next()` resolves with `{ ok: false }` instead of throwing, so the shared
// errorConversionMiddleware never sees service errors. Convert them from the result here.
const authedProcedure = baseAuthedProcedure.use(async ({ next }) => {
  const result = await next();
  if (!result.ok && result.error.cause instanceof ErrorWithCode) {
    throw convertErrorWithCodeToTRPCError(result.error.cause);
  }
  return result;
});

const companyAdminProcedure = authedProcedure.use(async ({ ctx, next }) => {
  if (ctx.user.role !== UserPermissionRole.ADMIN) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
  return next();
});

const memberInputSchema = z.object({ userId: z.number().int().positive() });

export const companyRouter = router({
  get: companyAdminProcedure.query(async () => {
    const { getCompanyService } = await import("@calcom/features/company/di/CompanyService.container");
    return getCompanyService().getForAdmin();
  }),

  create: companyAdminProcedure.input(createCompanyInputSchema).mutation(async ({ input }) => {
    const { getCompanyService } = await import("@calcom/features/company/di/CompanyService.container");
    return getCompanyService().create(input);
  }),

  update: companyAdminProcedure.input(updateCompanyInputSchema).mutation(async ({ input }) => {
    const { getCompanyService } = await import("@calcom/features/company/di/CompanyService.container");
    return getCompanyService().update(input);
  }),

  searchUsers: companyAdminProcedure
    .input(z.object({ search: z.string().trim().min(1).max(100) }))
    .query(async ({ input }) => {
      const { getCompanyService } = await import("@calcom/features/company/di/CompanyService.container");
      return getCompanyService().searchUsers(input.search);
    }),

  addMember: companyAdminProcedure.input(memberInputSchema).mutation(async ({ input }) => {
    const { getCompanyService } = await import("@calcom/features/company/di/CompanyService.container");
    await getCompanyService().addMember(input.userId);
  }),

  removeMember: companyAdminProcedure.input(memberInputSchema).mutation(async ({ input }) => {
    const { getCompanyService } = await import("@calcom/features/company/di/CompanyService.container");
    await getCompanyService().removeMember(input.userId);
  }),

  setMemberVisibility: companyAdminProcedure
    .input(memberInputSchema.extend({ showOnCompanyPage: z.boolean() }))
    .mutation(async ({ input }) => {
      const { getCompanyService } = await import("@calcom/features/company/di/CompanyService.container");
      await getCompanyService().setMemberVisibility(input.userId, input.showOnCompanyPage);
    }),

  listEvents: companyAdminProcedure.query(async () => {
    const { getCompanyEventTypeService } = await import(
      "@calcom/features/company/di/CompanyEventTypeService.container"
    );
    return getCompanyEventTypeService().listForAdmin();
  }),

  createEvent: companyAdminProcedure.input(createCompanyEventInputSchema).mutation(async ({ input }) => {
    const { getCompanyEventTypeService } = await import(
      "@calcom/features/company/di/CompanyEventTypeService.container"
    );
    return getCompanyEventTypeService().createEvent(input);
  }),

  setEventHosts: companyAdminProcedure.input(setCompanyEventHostsInputSchema).mutation(async ({ input }) => {
    const { getCompanyEventTypeService } = await import(
      "@calcom/features/company/di/CompanyEventTypeService.container"
    );
    await getCompanyEventTypeService().setHosts(input);
  }),

  deleteEvent: companyAdminProcedure.input(companyEventIdInputSchema).mutation(async ({ input }) => {
    const { getCompanyEventTypeService } = await import(
      "@calcom/features/company/di/CompanyEventTypeService.container"
    );
    await getCompanyEventTypeService().deleteEvent(input.eventTypeId);
  }),

  myCompany: authedProcedure.query(async ({ ctx }) => {
    const { getCompanyService } = await import("@calcom/features/company/di/CompanyService.container");
    return getCompanyService().getCompanySlugForMember(ctx.user.id);
  }),
});
