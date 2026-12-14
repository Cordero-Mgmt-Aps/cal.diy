import type { OutlookAppRegistrationDto } from "@calcom/lib/dto/OutlookAppRegistrationDto";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DeleteOutlookAppRegistrationDialog } from "./DeleteOutlookAppRegistrationDialog";

const deleteMutate = vi.fn();

vi.mock("@calcom/lib/hooks/useLocale", () => ({
  useLocale: () => ({
    t: (key: string, vars?: { name?: string }) => (vars?.name !== undefined ? `${key}:${vars.name}` : key),
  }),
}));
vi.mock("@calcom/trpc/react", () => ({
  trpc: {
    useUtils: () => ({ viewer: { outlookAppRegistrations: { list: { invalidate: vi.fn() } } } }),
    viewer: {
      outlookAppRegistrations: {
        delete: { useMutation: () => ({ mutate: deleteMutate, isPending: false }) },
      },
    },
  },
}));
vi.mock("@calcom/ui/components/toast", () => ({ showToast: vi.fn() }));
vi.mock("@calcom/ui/components/dialog", () => ({
  Dialog: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? <div>{children}</div> : null,
  ConfirmationDialogContent: ({ children, onConfirm }: { children: ReactNode; onConfirm: () => void }) => (
    <div>
      {children}
      <button type="button" onClick={onConfirm}>
        dialog-confirm
      </button>
    </div>
  ),
}));

const registration: OutlookAppRegistrationDto = {
  id: "r2",
  displayName: "Contoso",
  clientId: "22222222-2222-2222-2222-222222222222",
  tenant: "common",
  hasSecret: true,
  connectionCount: 0,
  isDefault: false,
};

describe("DeleteOutlookAppRegistrationDialog", () => {
  beforeEach(() => vi.clearAllMocks());

  it("asks for confirmation naming the registration and deletes only on confirm", () => {
    render(<DeleteOutlookAppRegistrationDialog registration={registration} onClose={vi.fn()} />);
    expect(screen.getByText("outlook_registration_delete_confirm:Contoso")).toBeTruthy();
    expect(deleteMutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("dialog-confirm"));
    expect(deleteMutate).toHaveBeenCalledWith({ id: "r2" });
  });

  it("renders nothing when no registration is selected", () => {
    render(<DeleteOutlookAppRegistrationDialog registration={null} onClose={vi.fn()} />);
    expect(screen.queryByText("dialog-confirm")).toBeNull();
  });
});
