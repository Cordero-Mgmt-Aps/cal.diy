import {
  createOutlookAppRegistrationInputSchema,
  outlookAppRegistrationIdInputSchema,
  updateOutlookAppRegistrationInputSchema,
} from "@calcom/features/outlook-app-registrations/lib/outlookAppRegistrationSchemas";
import { ErrorWithCode } from "@calcom/lib/errors";
import { UserPermissionRole } from "@calcom/prisma/enums";
import { TRPCError } from "@trpc/server";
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

const adminProcedure = authedProcedure.use(async ({ ctx, next }) => {
  if (ctx.user.role !== UserPermissionRole.ADMIN) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
  return next();
});

const loadService = async () => {
  const { getOutlookAppRegistrationService } = await import(
    "@calcom/features/outlook-app-registrations/di/OutlookAppRegistrationService.container"
  );
  return getOutlookAppRegistrationService();
};

export const outlookAppRegistrationsRouter = router({
  list: adminProcedure.query(async () => {
    return (await loadService()).listForAdmin();
  }),

  create: adminProcedure.input(createOutlookAppRegistrationInputSchema).mutation(async ({ input }) => {
    return (await loadService()).create(input);
  }),

  update: adminProcedure.input(updateOutlookAppRegistrationInputSchema).mutation(async ({ input }) => {
    return (await loadService()).update(input);
  }),

  delete: adminProcedure.input(outlookAppRegistrationIdInputSchema).mutation(async ({ input }) => {
    return (await loadService()).delete(input.id);
  }),
});
