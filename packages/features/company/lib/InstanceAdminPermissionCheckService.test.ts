import { beforeEach, describe, expect, it, vi } from "vitest";

const isInstanceAdmin = vi.fn();

vi.mock("@calcom/features/company/di/CompanyService.container", () => ({
  getCompanyService: () => ({ isInstanceAdmin }),
}));

import { InstanceAdminPermissionCheckService } from "./InstanceAdminPermissionCheckService";

describe("InstanceAdminPermissionCheckService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows the instance admin and refuses everyone else", async () => {
    isInstanceAdmin.mockImplementation(async (userId: number) => userId === 1);
    const service = new InstanceAdminPermissionCheckService();
    const args = { teamId: 5, permission: "eventType.read", fallbackRoles: ["ADMIN"] };

    expect(await service.checkPermission({ userId: 1, ...args })).toBe(true);
    expect(await service.checkPermission({ userId: 2, ...args })).toBe(false);
    expect(await service.hasPermission({ userId: 1, ...args })).toBe(true);
    expect(await service.hasPermission({ userId: 2, ...args })).toBe(false);
    expect(isInstanceAdmin).toHaveBeenCalledWith(2);
  });

  it("returns no team ids so booking lists stay limited to own bookings", async () => {
    const service = new InstanceAdminPermissionCheckService();
    expect(await service.getTeamIdsWithPermission({ userId: 1, permission: "x" })).toEqual([]);
    expect(isInstanceAdmin).not.toHaveBeenCalled();
  });
});
