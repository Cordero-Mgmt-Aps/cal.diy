import type { CompanyPublicPageDto } from "@calcom/lib/dto/CompanyDto";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CompanyPublicView } from "./company-public-view";

vi.mock("@calcom/features/bookings/Booker/utils/use-brand-colors", () => ({
  useBrandColors: vi.fn(),
}));

vi.mock("@calcom/lib/hooks/useLocale", () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

vi.mock("@calcom/ui/components/avatar", () => ({
  Avatar: ({ imageSrc, alt }: { imageSrc?: string | null; alt: string }) => (
    <img src={imageSrc ?? ""} alt={alt} />
  ),
}));

const baseCompany: CompanyPublicPageDto = {
  name: "Acme",
  slug: "acme",
  logoUrl: null,
  brandColor: null,
  darkBrandColor: null,
  members: [
    { name: "Alice Adams", username: "alice", avatarUrl: null },
    { name: null, username: "bob", avatarUrl: null },
  ],
};

describe("CompanyPublicView", () => {
  it("lists members in the given order, linking to their booking pages", () => {
    render(<CompanyPublicView company={baseCompany} />);

    const links = screen.getAllByTestId("company-member-link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/alice", "/bob"]);
    expect(links[0].textContent).toContain("Alice Adams");
    expect(links[1].textContent).toContain("bob");
  });

  it("shows the empty state when no member is listed", () => {
    render(<CompanyPublicView company={{ ...baseCompany, members: [] }} />);

    expect(screen.getByTestId("company-empty").textContent).toBe("company_page_empty");
    expect(screen.queryByTestId("company-members")).toBeNull();
  });

  it("renders the name and falls back to a placeholder logo", () => {
    render(<CompanyPublicView company={baseCompany} />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Acme");
    expect(screen.getByAltText("Acme").getAttribute("src")).toContain("ui-avatars.com");
  });
});
