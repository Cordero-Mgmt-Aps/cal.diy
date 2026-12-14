import { getCompanyService } from "@calcom/features/company/di/CompanyService.container";

type PermissionCheckArgs = { userId: number } & Record<string, unknown>;

// Stands in for the parent's role-based permission service, which this fork does not ship.
// The company has a single administrator, the instance admin, so every team-level
// permission resolves to that one check.
export class InstanceAdminPermissionCheckService {
  constructor(_prisma?: unknown) {}

  async checkPermission(args: PermissionCheckArgs): Promise<boolean> {
    return getCompanyService().isInstanceAdmin(args.userId);
  }

  async hasPermission(args: PermissionCheckArgs): Promise<boolean> {
    return getCompanyService().isInstanceAdmin(args.userId);
  }

  async getTeamIdsWithPermission(..._args: unknown[]): Promise<number[]> {
    return [];
  }
}
