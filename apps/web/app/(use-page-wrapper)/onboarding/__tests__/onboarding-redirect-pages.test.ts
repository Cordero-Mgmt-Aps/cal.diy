import { beforeEach, describe, expect, it, vi } from "vitest";

const { redirectToPersonalOnboarding } = vi.hoisted(() => ({
  redirectToPersonalOnboarding: vi.fn(),
}));

vi.mock("../../../../modules/onboarding/lib/redirect-to-personal-onboarding", () => ({
  redirectToPersonalOnboarding,
}));
vi.mock("app/_utils", () => ({ _generateMetadata: vi.fn() }));

describe("onboarding pages redirect to personal setup", () => {
  beforeEach(() => {
    redirectToPersonalOnboarding.mockClear();
  });

  it.each([
    ["getting-started", () => import("../getting-started/page")],
    ["teams", () => import("../teams/[[...rest]]/page")],
    ["organization", () => import("../organization/[[...rest]]/page")],
  ])("%s calls the redirect helper once", async (_name, load) => {
    const { default: Page } = await load();
    await Page();
    expect(redirectToPersonalOnboarding).toHaveBeenCalledTimes(1);
  });
});
