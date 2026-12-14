import { getCompanyEventTypeService } from "@calcom/features/company/di/CompanyEventTypeService.container";
import { getCompanyService } from "@calcom/features/company/di/CompanyService.container";
import { TRPCError } from "@trpc/server";
import { convertErrorWithCodeToTRPCError } from "../../../lib/toTRPCError";

// Guards run inside parent procedures, where the shared error conversion does not apply,
// so service errors are converted here.
async function isCompanyTeam(teamId: number): Promise<boolean> {
  try {
    const company = await getCompanyService().getForAdmin();
    return company?.id === teamId;
  } catch (error) {
    throw convertErrorWithCodeToTRPCError(error);
  }
}

export async function assertTeamIsNotCompany(teamId: number): Promise<void> {
  if (!(await isCompanyTeam(teamId))) return;
  throw new TRPCError({
    code: "BAD_REQUEST",
    message: "company_events_managed_on_company_screen",
  });
}

export async function assertCompanyEventTypeUpdateAllowed(
  input: { id: number } & Record<string, unknown>
): Promise<void> {
  try {
    await getCompanyEventTypeService().assertUpdateAllowed(input);
  } catch (error) {
    throw convertErrorWithCodeToTRPCError(error);
  }
}

export async function assertInstanceAdminForCompanyTeam({
  user,
  teamId,
}: {
  user: { role: string };
  teamId: number;
}): Promise<void> {
  if (user.role === "ADMIN") return;
  if (!(await isCompanyTeam(teamId))) return;
  throw new TRPCError({
    code: "FORBIDDEN",
    message: "company_event_admin_only",
  });
}
