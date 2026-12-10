import type { CompanyMemberDto } from "@calcom/lib/dto/CompanyDto";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CompanyMembersSection } from "./CompanyMembersSection";

const setVisibilityMutate = vi.fn();
const removeMutate = vi.fn();

vi.mock("@calcom/lib/hooks/useLocale", () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

vi.mock("@calcom/trpc/react", () => ({
  trpc: {
    useUtils: () => ({
      viewer: { company: { get: { invalidate: vi.fn() }, searchUsers: { invalidate: vi.fn() } } },
    }),
    viewer: {
      company: {
        setMemberVisibility: { useMutation: () => ({ mutate: setVisibilityMutate, isPending: false }) },
        removeMember: { useMutation: () => ({ mutate: removeMutate, isPending: false }) },
      },
    },
  },
}));

vi.mock("./AddCompanyMember", () => ({ AddCompanyMember: () => <div /> }));

vi.mock("@calcom/ui/components/avatar", () => ({ Avatar: () => <span /> }));
vi.mock("@calcom/ui/components/badge", () => ({
  Badge: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));
vi.mock("@calcom/ui/components/button", () => ({
  Button: ({ children, onClick }: { children: ReactNode; onClick?: () => void }) => (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  ),
}));
vi.mock("@calcom/ui/components/toast", () => ({ showToast: vi.fn() }));
vi.mock("@calcom/ui/components/form", () => ({
  Switch: ({
    label,
    checked,
    onCheckedChange,
  }: {
    label: string;
    checked: boolean;
    onCheckedChange: (c: boolean) => void;
  }) => (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(e) => onCheckedChange(e.target.checked)}
    />
  ),
}));
vi.mock("@calcom/ui/components/dialog", () => ({
  Dialog: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? <div>{children}</div> : null,
  ConfirmationDialogContent: ({
    title,
    children,
    onConfirm,
  }: {
    title: string;
    children: ReactNode;
    onConfirm: () => void;
  }) => (
    <div>
      <h3>{title}</h3>
      {children}
      <button type="button" onClick={onConfirm}>
        dialog-confirm
      </button>
    </div>
  ),
}));

const members: CompanyMemberDto[] = [
  {
    userId: 1,
    name: "Alice",
    username: "alice",
    email: "a@x.com",
    avatarUrl: null,
    locked: false,
    showOnCompanyPage: true,
  },
  {
    userId: 2,
    name: null,
    username: "bob",
    email: "b@x.com",
    avatarUrl: null,
    locked: false,
    showOnCompanyPage: false,
  },
];

describe("CompanyMembersSection", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the empty state when there are no members", () => {
    render(<CompanyMembersSection members={[]} />);
    expect(screen.getByText("company_no_members")).toBeTruthy();
  });

  it("marks hidden members with a badge", () => {
    render(<CompanyMembersSection members={members} />);
    expect(screen.getAllByText("hidden")).toHaveLength(1);
  });

  it("toggles visibility", () => {
    render(<CompanyMembersSection members={members} />);
    fireEvent.click(screen.getAllByLabelText("company_show_on_page")[0]);
    expect(setVisibilityMutate).toHaveBeenCalledWith({ userId: 1, showOnCompanyPage: false });
  });

  it("removes a member only after confirming", () => {
    render(<CompanyMembersSection members={members} />);
    fireEvent.click(screen.getAllByText("remove_member")[0]);
    expect(removeMutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("dialog-confirm"));
    expect(removeMutate).toHaveBeenCalledWith({ userId: 1 });
  });
});
