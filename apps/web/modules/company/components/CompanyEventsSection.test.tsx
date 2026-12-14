import type { CompanyEventsAdminDto } from "@calcom/lib/dto/CompanyEventTypeDto";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CompanyEventsSection } from "./CompanyEventsSection";

const deleteMutate = vi.fn();
const setHostsMutate = vi.fn();
let listData: CompanyEventsAdminDto = { events: [], eligibleMembers: [] };

vi.mock("@calcom/lib/hooks/useLocale", () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

vi.mock("@calcom/lib/constants", () => ({ WEBAPP_URL: "http://localhost:3000" }));

vi.mock("@calcom/trpc/react", () => ({
  trpc: {
    useUtils: () => ({ viewer: { company: { listEvents: { invalidate: vi.fn() } } } }),
    viewer: {
      company: {
        listEvents: { useQuery: () => ({ data: listData, isPending: false, error: null }) },
        createEvent: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
        setEventHosts: { useMutation: () => ({ mutate: setHostsMutate, isPending: false }) },
        deleteEvent: { useMutation: () => ({ mutate: deleteMutate, isPending: false }) },
      },
    },
  },
}));

vi.mock("@calcom/ui/components/avatar", () => ({ Avatar: () => <span /> }));
vi.mock("@calcom/ui/components/skeleton", () => ({ SkeletonText: () => <span /> }));
vi.mock("@calcom/ui/components/badge", () => ({
  Badge: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));
vi.mock("@calcom/ui/components/button", () => ({
  Button: ({ children, onClick, href }: { children: ReactNode; onClick?: () => void; href?: string }) =>
    href ? (
      <a href={href}>{children}</a>
    ) : (
      <button type="button" onClick={onClick}>
        {children}
      </button>
    ),
}));
vi.mock("@calcom/ui/components/toast", () => ({ showToast: vi.fn() }));
vi.mock("@calcom/ui/components/form", () => ({
  Checkbox: ({
    id,
    checked,
    onCheckedChange,
  }: {
    id: string;
    checked: boolean;
    onCheckedChange: (c: boolean) => void;
  }) => (
    <input id={id} type="checkbox" checked={checked} onChange={(e) => onCheckedChange(e.target.checked)} />
  ),
  Label: ({ children }: { children: ReactNode }) => <label>{children}</label>,
  Select: () => <div />,
  TextField: () => <input />,
}));
vi.mock("@calcom/ui/components/dialog", () => ({
  Dialog: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? <div>{children}</div> : null,
  DialogContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogHeader: ({ title }: { title: string }) => <h3>{title}</h3>,
  DialogFooter: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  ConfirmationDialogContent: ({ children, onConfirm }: { children: ReactNode; onConfirm: () => void }) => (
    <div>
      {children}
      <button type="button" onClick={onConfirm}>
        dialog-confirm
      </button>
    </div>
  ),
}));

const members = [
  { userId: 1, name: "Alice", username: "alice", avatarUrl: null },
  { userId: 2, name: null, username: "bob", avatarUrl: null },
];

describe("CompanyEventsSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listData = { events: [], eligibleMembers: members };
  });

  it("shows the empty state", () => {
    render(<CompanyEventsSection companySlug="acme" />);
    expect(screen.getByText("company_events_empty")).toBeTruthy();
  });

  it("shows the no hosts and hidden badges and the edit link", () => {
    listData = {
      events: [
        { id: 7, title: "Intro", slug: "intro", length: 30, hidden: true, hostUserIds: [] },
        { id: 8, title: "Demo", slug: "demo", length: 15, hidden: false, hostUserIds: [1] },
      ],
      eligibleMembers: members,
    };
    render(<CompanyEventsSection companySlug="acme" />);
    expect(screen.getAllByText("company_event_no_hosts")).toHaveLength(1);
    expect(screen.getAllByText("hidden")).toHaveLength(1);
    expect(screen.getAllByText("edit")[0].closest("a")?.getAttribute("href")).toBe(
      "/event-types/7?tabName=setup"
    );
  });

  it("lists only the eligible members in the hosts dialog", () => {
    listData = {
      events: [{ id: 8, title: "Demo", slug: "demo", length: 15, hidden: false, hostUserIds: [1] }],
      eligibleMembers: members,
    };
    render(<CompanyEventsSection companySlug="acme" />);
    fireEvent.click(screen.getByText("company_event_manage_hosts"));
    expect(screen.getAllByTestId("company-event-host-option")).toHaveLength(2);
    expect(screen.getByText("Alice")).toBeTruthy();
    expect(screen.queryByText("carol")).toBeNull();
    fireEvent.click(screen.getByText("save"));
    expect(setHostsMutate).toHaveBeenCalledWith({ eventTypeId: 8, userIds: [1] });
  });

  it("deletes only after confirming", () => {
    listData = {
      events: [{ id: 8, title: "Demo", slug: "demo", length: 15, hidden: false, hostUserIds: [1] }],
      eligibleMembers: members,
    };
    render(<CompanyEventsSection companySlug="acme" />);
    fireEvent.click(screen.getByText("delete"));
    expect(deleteMutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("dialog-confirm"));
    expect(deleteMutate).toHaveBeenCalledWith({ eventTypeId: 8 });
  });

  it("shows the no eligible members message", () => {
    listData = {
      events: [{ id: 8, title: "Demo", slug: "demo", length: 15, hidden: false, hostUserIds: [] }],
      eligibleMembers: [],
    };
    render(<CompanyEventsSection companySlug="acme" />);
    fireEvent.click(screen.getByText("company_event_manage_hosts"));
    expect(screen.getByText("company_event_no_eligible_members")).toBeTruthy();
  });
});
