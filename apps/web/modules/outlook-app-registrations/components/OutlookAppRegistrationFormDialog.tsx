"use client";

import {
  createOutlookAppRegistrationInputSchema,
  updateOutlookAppRegistrationInputSchema,
} from "@calcom/features/outlook-app-registrations/lib/outlookAppRegistrationSchemas";
import type { OutlookAppRegistrationDto } from "@calcom/lib/dto/OutlookAppRegistrationDto";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { trpc } from "@calcom/trpc/react";
import { Button } from "@calcom/ui/components/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "@calcom/ui/components/dialog";
import { TextField } from "@calcom/ui/components/form";
import { showToast } from "@calcom/ui/components/toast";
import { useEffect, useState } from "react";

type Field = "displayName" | "clientId" | "clientSecret" | "tenant";
type FieldErrors = Partial<Record<Field, string>>;
type TenantMode = "any" | "specific";

const FIELDS: readonly Field[] = ["displayName", "clientId", "clientSecret", "tenant"];

const isField = (value: unknown): value is Field => FIELDS.some((field) => field === value);

const readServerFieldErrors = (data: unknown): FieldErrors => {
  if (typeof data !== "object" || data === null || !("zodError" in data)) return {};
  const zodError = data.zodError;
  if (typeof zodError !== "object" || zodError === null || !("fieldErrors" in zodError)) return {};
  const fieldErrors = zodError.fieldErrors;
  if (typeof fieldErrors !== "object" || fieldErrors === null) return {};
  const result: FieldErrors = {};
  for (const [key, messages] of Object.entries(fieldErrors)) {
    if (isField(key) && Array.isArray(messages) && typeof messages[0] === "string") {
      result[key] = messages[0];
    }
  }
  return result;
};

export function OutlookAppRegistrationFormDialog({
  open,
  onOpenChange,
  registration,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  registration: OutlookAppRegistrationDto | null;
}) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const isEdit = registration !== null;
  const [displayName, setDisplayName] = useState("");
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [tenantMode, setTenantMode] = useState<TenantMode>("any");
  const [tenantValue, setTenantValue] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (!open) return;
    setDisplayName(registration?.displayName ?? "");
    setClientId("");
    setClientSecret("");
    setTenantMode("any");
    setTenantValue("");
    setErrors({});
  }, [open, registration]);

  const close = () => {
    setClientSecret("");
    onOpenChange(false);
  };

  const handleError = (error: { message: string; data?: unknown }) => {
    const fieldErrors = readServerFieldErrors(error.data);
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }
    if (error.message === "outlook_registration_name_taken") {
      setErrors({ displayName: error.message });
      return;
    }
    showToast(t(error.message), "error");
  };

  const createMutation = trpc.viewer.outlookAppRegistrations.create.useMutation({
    onSuccess: async () => {
      await utils.viewer.outlookAppRegistrations.list.invalidate();
      showToast(t("outlook_registration_created"), "success");
      close();
    },
    onError: handleError,
  });

  const updateMutation = trpc.viewer.outlookAppRegistrations.update.useMutation({
    onSuccess: async () => {
      await utils.viewer.outlookAppRegistrations.list.invalidate();
      showToast(t("outlook_registration_updated"), "success");
      close();
    },
    onError: handleError,
  });

  const pending = createMutation.isPending || updateMutation.isPending;

  const collectIssues = (issues: { path: PropertyKey[]; message: string }[]) => {
    const next: FieldErrors = {};
    for (const issue of issues) {
      const field = issue.path[0];
      if (isField(field)) next[field] ??= issue.message;
    }
    setErrors(next);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (registration) {
      const parsed = updateOutlookAppRegistrationInputSchema.safeParse({
        id: registration.id,
        displayName,
        ...(clientSecret ? { clientSecret } : {}),
      });
      if (!parsed.success) {
        collectIssues(parsed.error.issues);
        return;
      }
      setErrors({});
      updateMutation.mutate(parsed.data);
      setClientSecret("");
      return;
    }
    const parsed = createOutlookAppRegistrationInputSchema.safeParse({
      displayName,
      clientId,
      clientSecret,
      tenant: tenantMode === "any" ? "common" : tenantValue,
    });
    if (!parsed.success) {
      collectIssues(parsed.error.issues);
      return;
    }
    setErrors({});
    createMutation.mutate(parsed.data);
    setClientSecret("");
  };

  const hint = (field: Field, fallback?: string) => {
    const key = errors[field];
    return key ? t(key) : fallback;
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent enableOverflow>
        <DialogHeader title={isEdit ? t("outlook_registration_edit") : t("outlook_registration_add")} />
        <form onSubmit={handleSubmit} className="space-y-4">
          <TextField
            label={t("outlook_registration_display_name")}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            hint={hint("displayName")}
            color={errors.displayName ? "warning" : undefined}
          />
          {isEdit ? (
            <>
              <TextField
                label={t("outlook_registration_client_id")}
                value={registration.clientId}
                readOnly
                disabled
              />
              <TextField
                label={t("outlook_registration_tenant")}
                value={
                  registration.tenant === "common"
                    ? t("outlook_registration_tenant_any")
                    : registration.tenant
                }
                readOnly
                disabled
              />
            </>
          ) : (
            <TextField
              label={t("outlook_registration_client_id")}
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              hint={hint("clientId")}
              color={errors.clientId ? "warning" : undefined}
            />
          )}
          <TextField
            label={t("outlook_registration_client_secret")}
            type="password"
            autoComplete="new-password"
            value={clientSecret}
            onChange={(e) => setClientSecret(e.target.value)}
            hint={hint(
              "clientSecret",
              isEdit ? t("outlook_registration_client_secret_keep_hint") : undefined
            )}
            color={errors.clientSecret ? "warning" : undefined}
          />
          {!isEdit && (
            <fieldset className="space-y-2">
              <legend className="text-emphasis mb-1 text-sm font-medium">
                {t("outlook_registration_tenant")}
              </legend>
              <label className="text-default flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="outlook-tenant-mode"
                  checked={tenantMode === "any"}
                  onChange={() => setTenantMode("any")}
                />
                {t("outlook_registration_tenant_any")}
              </label>
              <label className="text-default flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="outlook-tenant-mode"
                  checked={tenantMode === "specific"}
                  onChange={() => setTenantMode("specific")}
                />
                {t("outlook_registration_tenant_specific")}
              </label>
              {tenantMode === "specific" && (
                <TextField
                  label={t("outlook_registration_tenant")}
                  value={tenantValue}
                  onChange={(e) => setTenantValue(e.target.value)}
                  hint={hint("tenant", t("outlook_registration_tenant_hint"))}
                  color={errors.tenant ? "warning" : undefined}
                />
              )}
              {tenantMode === "any" && errors.tenant && (
                <p className="text-error text-sm">{t(errors.tenant)}</p>
              )}
            </fieldset>
          )}
          <DialogFooter className="mt-6">
            <Button type="button" color="secondary" onClick={close}>
              {t("cancel")}
            </Button>
            <Button type="submit" loading={pending}>
              {t("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
