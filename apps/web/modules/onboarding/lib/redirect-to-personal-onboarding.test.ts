import { getServerSession } from "@calcom/features/auth/lib/getServerSession";
import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { redirectToPersonalOnboarding } from "./redirect-to-personal-onboarding";

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
  cookies: vi.fn().mockResolvedValue({ getAll: () => [] }),
}));

vi.mock("@lib/buildLegacyCtx", () => ({
  buildLegacyRequest: vi.fn(),
}));

vi.mock("@calcom/features/auth/lib/getServerSession", () => ({
  getServerSession: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

const mockGetServerSession = vi.mocked(getServerSession);
const mockRedirect = vi.mocked(redirect);

describe("redirectToPersonalOnboarding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends signed-out visitors to login", async () => {
    mockGetServerSession.mockResolvedValue(null);

    await expect(redirectToPersonalOnboarding()).rejects.toThrow("NEXT_REDIRECT:/auth/login");
    expect(mockRedirect).toHaveBeenCalledTimes(1);
  });

  it("sends a session without a user id to login", async () => {
    mockGetServerSession.mockResolvedValue({ user: {} } as Awaited<ReturnType<typeof getServerSession>>);

    await expect(redirectToPersonalOnboarding()).rejects.toThrow("NEXT_REDIRECT:/auth/login");
    expect(mockRedirect).toHaveBeenCalledTimes(1);
  });

  it("sends signed-in users to personal settings", async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: 1 } } as Awaited<
      ReturnType<typeof getServerSession>
    >);

    await expect(redirectToPersonalOnboarding()).rejects.toThrow(
      "NEXT_REDIRECT:/onboarding/personal/settings"
    );
    expect(mockRedirect).toHaveBeenCalledTimes(1);
  });
});
