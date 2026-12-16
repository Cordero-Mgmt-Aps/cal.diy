import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OutlookRegistrationPicker } from "./OutlookRegistrationPicker";

const showToast = vi.fn();

vi.mock("@calcom/lib/hooks/useLocale", () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));
vi.mock("@calcom/ui/components/toast", () => ({ showToast: (...args: unknown[]) => showToast(...args) }));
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

const options = [
  { id: "default", displayName: "Default" },
  { id: "reg-2", displayName: "Contoso" },
];
const state = '{"returnTo":"/apps/installed/calendar"}';

describe("OutlookRegistrationPicker", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    Object.defineProperty(window, "location", { value: { href: "" }, writable: true });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("renders the options with the first one selected", () => {
    render(<OutlookRegistrationPicker options={options} state={state} backUrl="/back" />);
    expect(screen.getByLabelText("Default")).toBeChecked();
    expect(screen.getByLabelText("Contoso")).not.toBeChecked();
  });

  it("calls the endpoint with state and chosen id and navigates to the returned url", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ url: "https://login.example/authorize" }) });
    render(<OutlookRegistrationPicker options={options} state={state} backUrl="/back" />);
    fireEvent.click(screen.getByLabelText("Contoso"));
    fireEvent.click(screen.getByText("outlook_registration_continue"));
    await waitFor(() => expect(window.location.href).toBe("https://login.example/authorize"));
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/integrations/office365calendar/add?state=${encodeURIComponent(state)}&registrationId=reg-2`
    );
  });

  it("shows an error toast when the endpoint answers 400", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ message: "outlook_registration_not_found" }),
    });
    render(<OutlookRegistrationPicker options={options} state={state} backUrl="/back" />);
    fireEvent.click(screen.getByText("outlook_registration_continue"));
    await waitFor(() => expect(showToast).toHaveBeenCalledWith("outlook_registration_not_found", "error"));
    expect(window.location.href).toBe("");
  });

  it("shows the expired message and makes no request without state", () => {
    render(<OutlookRegistrationPicker options={options} state={null} backUrl="/back" />);
    expect(screen.getByText("outlook_registration_choose_expired")).toBeInTheDocument();
    expect(screen.queryByText("outlook_registration_continue")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
