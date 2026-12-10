import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCompanyNavigationItem } from "./useCompanyNavigationItem";

const useQuery = vi.fn();

vi.mock("@calcom/trpc/react", () => ({
  trpc: { viewer: { company: { myCompany: { useQuery: (...args: unknown[]) => useQuery(...args) } } } },
}));

describe("useCompanyNavigationItem", () => {
  beforeEach(() => {
    useQuery.mockReset();
  });

  it("returns null when there is no data", () => {
    useQuery.mockReturnValue({ data: undefined });
    const { result } = renderHook(() => useCompanyNavigationItem());
    expect(result.current).toBeNull();
  });

  it("returns null when the user is not a member", () => {
    useQuery.mockReturnValue({ data: null });
    const { result } = renderHook(() => useCompanyNavigationItem());
    expect(result.current).toBeNull();
  });

  it("links to the public company page", () => {
    useQuery.mockReturnValue({ data: { slug: "acme" } });
    const { result } = renderHook(() => useCompanyNavigationItem());
    expect(result.current).toMatchObject({ name: "company", href: "/team/acme", icon: "building" });
  });
});
