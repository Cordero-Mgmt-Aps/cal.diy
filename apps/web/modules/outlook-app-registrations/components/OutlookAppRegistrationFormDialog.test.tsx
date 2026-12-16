import type { OutlookAppRegistrationDto } from "@calcom/lib/dto/OutlookAppRegistrationDto";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OutlookAppRegistrationFormDialog } from "./OutlookAppRegistrationFormDialog";

const createMutate = vi.fn();
const updateMutate = vi.fn();
const invalidate = vi.fn();
let createOptions: { onError?: (error: unknown) => void } = {};

vi.mock("@calcom/lib/hooks/useLocale", () => ({ useLocale: () => ({ t: (key: string) => key }) }));
vi.mock("@calcom/trpc/react", () => ({
  trpc: {
    useUtils: () => ({ viewer: { outlookAppRegistrations: { list: { invalidate } } } }),
    viewer: {
      outlookAppRegistrations: {
        create: {
          useMutation: (options: { onError?: (error: unknown) => void }) => {
            createOptions = options;
            return { mutate: createMutate, isPending: false };
          },
        },
        update: { useMutation: () => ({ mutate: updateMutate, isPending: false }) },
      },
    },
  },
}));
vi.mock("@calcom/ui/components/toast", () => ({ showToast: vi.fn() }));
vi.mock("@calcom/ui/components/button", () => ({
  Button: ({
    children,
    onClick,
    type,
  }: {
    children: ReactNode;
    onClick?: () => void;
    type?: "button" | "submit";
  }) => (
    <button type={type ?? "button"} onClick={onClick}>
      {children}
    </button>
  ),
}));
vi.mock("@calcom/ui/components/dialog", () => ({
  Dialog: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? <div>{children}</div> : null,
  DialogContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogHeader: ({ title }: { title: string }) => <h2>{title}</h2>,
  DialogFooter: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@calcom/ui/components/form", () => ({
  TextField: ({
    label,
    value,
    onChange,
    hint,
    type,
    autoComplete,
    readOnly,
  }: {
    label: string;
    value: string;
    onChange?: (e: ChangeEvent<HTMLInputElement>) => void;
    hint?: string;
    type?: string;
    autoComplete?: string;
    readOnly?: boolean;
  }) => (
    <div>
      <label>
        {label}
        <input
          aria-label={label}
          type={type}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          readOnly={readOnly}
        />
      </label>
      {hint && <span>{hint}</span>}
    </div>
  ),
}));

const GUID = "11111111-1111-1111-1111-111111111111";

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const submit = () => fireEvent.submit(screen.getByText("save").closest("form") as HTMLFormElement);

const existing: OutlookAppRegistrationDto = {
  id: "r1",
  displayName: "Contoso",
  clientId: GUID,
  tenant: "contoso.onmicrosoft.com",
  hasSecret: true,
  connectionCount: 0,
  isDefault: false,
};

describe("OutlookAppRegistrationFormDialog", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends the create form values", () => {
    render(<OutlookAppRegistrationFormDialog open onOpenChange={vi.fn()} registration={null} />);
    fill("outlook_registration_display_name", " Fabrikam ");
    fill("outlook_registration_client_id", GUID);
    fill("outlook_registration_client_secret", "s3cret");
    submit();
    expect(createMutate).toHaveBeenCalledWith({
      displayName: "Fabrikam",
      clientId: GUID,
      clientSecret: "s3cret",
      tenant: "common",
    });
  });

  it("uses the specific tenant when chosen", () => {
    render(<OutlookAppRegistrationFormDialog open onOpenChange={vi.fn()} registration={null} />);
    fill("outlook_registration_display_name", "Fabrikam");
    fill("outlook_registration_client_id", GUID);
    fill("outlook_registration_client_secret", "s3cret");
    fireEvent.click(screen.getByLabelText("outlook_registration_tenant_specific"));
    fill("outlook_registration_tenant", "Contoso.onmicrosoft.com");
    submit();
    expect(createMutate).toHaveBeenCalledWith(expect.objectContaining({ tenant: "contoso.onmicrosoft.com" }));
  });

  it("shows local validation messages under the field and does not submit", () => {
    render(<OutlookAppRegistrationFormDialog open onOpenChange={vi.fn()} registration={null} />);
    submit();
    expect(createMutate).not.toHaveBeenCalled();
    expect(screen.getByText("outlook_registration_name_required")).toBeTruthy();
    expect(screen.getByText("outlook_registration_client_id_invalid")).toBeTruthy();
    expect(screen.getByText("outlook_registration_client_secret_required")).toBeTruthy();
  });

  it("shows a server field error under its field", () => {
    render(<OutlookAppRegistrationFormDialog open onOpenChange={vi.fn()} registration={null} />);
    fireEvent.click(screen.getByText("outlook_registration_tenant_specific", { selector: "label" }));
    createOptions.onError?.({
      message: "Invalid input",
      data: { zodError: { fieldErrors: { clientId: ["outlook_registration_client_id_invalid"] } } },
    });
    return screen.findByText("outlook_registration_client_id_invalid").then((node) => {
      expect(node).toBeTruthy();
    });
  });

  it("shows a taken name under the display name field", async () => {
    render(<OutlookAppRegistrationFormDialog open onOpenChange={vi.fn()} registration={null} />);
    createOptions.onError?.({ message: "outlook_registration_name_taken" });
    expect(await screen.findByText("outlook_registration_name_taken")).toBeTruthy();
  });

  it("edit never pre-fills the secret and sends none when left empty", () => {
    render(<OutlookAppRegistrationFormDialog open onOpenChange={vi.fn()} registration={existing} />);
    const secret = screen.getByLabelText("outlook_registration_client_secret") as HTMLInputElement;
    expect(secret.value).toBe("");
    expect(secret.type).toBe("password");
    expect(secret.autocomplete).toBe("new-password");
    expect(screen.getByText("outlook_registration_client_secret_keep_hint")).toBeTruthy();
    expect((screen.getByLabelText("outlook_registration_client_id") as HTMLInputElement).readOnly).toBe(true);
    fill("outlook_registration_display_name", "Contoso EU");
    submit();
    expect(updateMutate).toHaveBeenCalledTimes(1);
    expect(updateMutate.mock.calls[0][0]).toEqual({ id: "r1", displayName: "Contoso EU" });
    expect("clientSecret" in updateMutate.mock.calls[0][0]).toBe(false);
  });

  it("edit sends the new secret when typed and clears it from the field", () => {
    render(<OutlookAppRegistrationFormDialog open onOpenChange={vi.fn()} registration={existing} />);
    fill("outlook_registration_client_secret", "new-secret");
    submit();
    expect(updateMutate).toHaveBeenCalledWith({
      id: "r1",
      displayName: "Contoso",
      clientSecret: "new-secret",
    });
    expect((screen.getByLabelText("outlook_registration_client_secret") as HTMLInputElement).value).toBe("");
  });
});
