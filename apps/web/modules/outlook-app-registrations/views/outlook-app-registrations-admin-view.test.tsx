import type { OutlookAppRegistrationDto } from "@calcom/lib/dto/OutlookAppRegistrationDto";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import OutlookAppRegistrationsAdminView from "./outlook-app-registrations-admin-view";

const listState: { data: OutlookAppRegistrationDto[] | undefined; isPending: boolean; isError: boolean } = {
  data: undefined,
  isPending: false,
  isError: false,
};
const formDialogSpy = vi.fn();
const deleteDialogSpy = vi.fn();

vi.mock("@calcom/lib/hooks/useLocale", () => ({
  useLocale: () => ({
    t: (key: string, vars?: { count?: number }) => (vars?.count !== undefined ? `${key}:${vars.count}` : key),
  }),
}));
vi.mock("@calcom/lib/constants", () => ({ WEBAPP_URL_FOR_OAUTH: "https://app.example.com" }));
vi.mock("@calcom/trpc/react", () => ({
  trpc: { viewer: { outlookAppRegistrations: { list: { useQuery: () => listState } } } },
}));
vi.mock("@calcom/ui/components/badge", () => ({
  Badge: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));
vi.mock("@calcom/ui/components/button", () => ({
  Button: ({
    children,
    onClick,
    disabled,
  }: {
    children: ReactNode;
    onClick?: () => void;
    disabled?: boolean;
  }) => (
    <button type="button" onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
}));
vi.mock("@calcom/ui/components/skeleton", () => ({ SkeletonText: () => <div /> }));
vi.mock("@calcom/ui/components/tooltip", () => ({
  Tooltip: ({ children, content }: { children: ReactNode; content: string }) => (
    <span title={content}>{children}</span>
  ),
}));
vi.mock("../components/OutlookAppRegistrationFormDialog", () => ({
  OutlookAppRegistrationFormDialog: (props: { open: boolean; registration: { id: string } | null }) => {
    formDialogSpy(props);
    return null;
  },
}));
vi.mock("../components/DeleteOutlookAppRegistrationDialog", () => ({
  DeleteOutlookAppRegistrationDialog: (props: { registration: { id: string } | null }) => {
    deleteDialogSpy(props);
    return null;
  },
}));

const rows: OutlookAppRegistrationDto[] = [
  {
    id: "default",
    displayName: "Default",
    clientId: "11111111-1111-1111-1111-111111111111",
    tenant: "common",
    hasSecret: true,
    connectionCount: 3,
    isDefault: true,
  },
  {
    id: "r2",
    displayName: "Contoso",
    clientId: "22222222-2222-2222-2222-222222222222",
    tenant: "contoso.onmicrosoft.com",
    hasSecret: false,
    connectionCount: 0,
    isDefault: false,
  },
];

describe("OutlookAppRegistrationsAdminView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listState.data = rows;
    listState.isPending = false;
    listState.isError = false;
  });

  it("renders the redirect URI and the apps keys note", () => {
    render(<OutlookAppRegistrationsAdminView />);
    expect(
      screen.getByText("https://app.example.com/api/integrations/office365calendar/callback")
    ).toBeTruthy();
    expect(screen.getByText("outlook_app_registrations_apps_keys_note")).toBeTruthy();
  });

  it("renders name, client id, tenant label, secret indicator and connection count", () => {
    render(<OutlookAppRegistrationsAdminView />);
    expect(screen.getByText("Default")).toBeTruthy();
    expect(screen.getByText("Contoso")).toBeTruthy();
    expect(screen.getByText(/11111111-1111-1111-1111-111111111111/)).toBeTruthy();
    expect(screen.getByText(/outlook_registration_tenant_any/)).toBeTruthy();
    expect(screen.getByText(/contoso\.onmicrosoft\.com/)).toBeTruthy();
    expect(screen.getByText("outlook_registration_secret_set")).toBeTruthy();
    expect(screen.getByText("outlook_registration_secret_missing")).toBeTruthy();
    expect(screen.getByText(/outlook_registration_connections: 3/)).toBeTruthy();
  });

  it("disables delete with the in-use text while connections exist", () => {
    render(<OutlookAppRegistrationsAdminView />);
    const deleteButtons = screen.getAllByText("delete") as HTMLButtonElement[];
    expect(deleteButtons[0].closest("button")?.disabled).toBe(true);
    expect(screen.getByTitle("outlook_registration_in_use:3")).toBeTruthy();
    expect(deleteButtons[1].closest("button")?.disabled).toBe(false);
  });

  it("opens the delete dialog for an unused registration", () => {
    render(<OutlookAppRegistrationsAdminView />);
    fireEvent.click(screen.getAllByText("delete")[1]);
    expect(deleteDialogSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ registration: expect.objectContaining({ id: "r2" }) })
    );
  });

  it("opens the form dialog for edit with the row and for create without one", () => {
    render(<OutlookAppRegistrationsAdminView />);
    fireEvent.click(screen.getAllByText("edit")[0]);
    expect(formDialogSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ open: true, registration: expect.objectContaining({ id: "default" }) })
    );
    fireEvent.click(screen.getByText("outlook_registration_add"));
    expect(formDialogSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ open: true, registration: null })
    );
  });

  it("shows the empty state", () => {
    listState.data = [];
    render(<OutlookAppRegistrationsAdminView />);
    expect(screen.getByText("outlook_registration_none")).toBeTruthy();
  });
});
