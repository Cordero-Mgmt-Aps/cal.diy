import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, redirect } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock("@calcom/features/auth/lib/getServerSession", () => ({ getServerSession }));
vi.mock("@calcom/features/settings/appDir/SettingsHeader", () => ({ default: () => null }));
vi.mock("@lib/buildLegacyCtx", () => ({ buildLegacyRequest: vi.fn(() => ({})) }));
vi.mock("app/_utils", () => ({
  _generateMetadata: vi.fn(),
  getTranslate: vi.fn(async () => (key: string) => key),
}));
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
  cookies: vi.fn(async () => ({})),
}));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@calcom/web/modules/company/views/company-admin-view", () => ({ default: () => null }));

describe("admin company page", () => {
  beforeEach(() => {
    getServerSession.mockReset();
    redirect.mockClear();
  });

  it("redirects a signed-out visitor to login", async () => {
    getServerSession.mockResolvedValue(null);
    const { default: Page } = await import("../page");
    await expect(Page()).rejects.toThrow("NEXT_REDIRECT:/auth/login");
  });

  it("redirects a non-admin to the profile settings", async () => {
    getServerSession.mockResolvedValue({ user: { id: 2, role: "USER" } });
    const { default: Page } = await import("../page");
    await expect(Page()).rejects.toThrow("NEXT_REDIRECT:/settings/my-account/profile");
  });

  it("renders for an admin", async () => {
    getServerSession.mockResolvedValue({ user: { id: 1, role: "ADMIN" } });
    const { default: Page } = await import("../page");
    const result = await Page();
    expect(redirect).not.toHaveBeenCalled();
    expect(result).toBeTruthy();
  });
});
