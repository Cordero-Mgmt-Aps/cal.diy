"use client";

import { WEBAPP_URL_FOR_OAUTH } from "@calcom/lib/constants";
import type { OutlookAppRegistrationDto } from "@calcom/lib/dto/OutlookAppRegistrationDto";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { trpc } from "@calcom/trpc/react";
import { Badge } from "@calcom/ui/components/badge";
import { Button } from "@calcom/ui/components/button";
import { SkeletonText } from "@calcom/ui/components/skeleton";
import { Tooltip } from "@calcom/ui/components/tooltip";
import { useState } from "react";
import { DeleteOutlookAppRegistrationDialog } from "../components/DeleteOutlookAppRegistrationDialog";
import { OutlookAppRegistrationFormDialog } from "../components/OutlookAppRegistrationFormDialog";

export default function OutlookAppRegistrationsAdminView() {
  const { t } = useLocale();
  const { data, isPending, isError } = trpc.viewer.outlookAppRegistrations.list.useQuery();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<OutlookAppRegistrationDto | null>(null);
  const [deleting, setDeleting] = useState<OutlookAppRegistrationDto | null>(null);

  const callbackUrl = `${WEBAPP_URL_FOR_OAUTH}/api/integrations/office365calendar/callback`;

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (registration: OutlookAppRegistrationDto) => {
    setEditing(registration);
    setFormOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="border-subtle space-y-2 rounded-xl border p-4 text-sm">
        <p className="text-default">{t("outlook_registration_redirect_uri_hint")}</p>
        <code className="bg-subtle text-emphasis block break-all rounded-md px-2 py-1">{callbackUrl}</code>
        <p className="text-subtle">{t("outlook_app_registrations_apps_keys_note")}</p>
      </div>

      <div className="flex justify-end">
        <Button StartIcon="plus" onClick={openCreate}>
          {t("outlook_registration_add")}
        </Button>
      </div>

      {isPending && (
        <div className="border-subtle space-y-4 rounded-xl border p-6">
          <SkeletonText className="h-8 w-full" />
          <SkeletonText className="h-8 w-full" />
        </div>
      )}

      {isError && <p className="text-error text-sm">{t("something_went_wrong")}</p>}

      {data && data.length === 0 && <p className="text-subtle text-sm">{t("outlook_registration_none")}</p>}

      {data && data.length > 0 && (
        <ul className="border-subtle divide-subtle divide-y rounded-xl border">
          {data.map((registration) => {
            const inUse = registration.connectionCount > 0;
            return (
              <li
                key={registration.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 space-y-1">
                  <p className="text-emphasis truncate text-sm font-medium">{registration.displayName}</p>
                  <p className="text-subtle truncate text-xs">
                    {t("outlook_registration_client_id")}: {registration.clientId}
                  </p>
                  <p className="text-subtle text-xs">
                    {t("outlook_registration_tenant")}:{" "}
                    {registration.tenant === "common"
                      ? t("outlook_registration_tenant_any")
                      : registration.tenant}
                  </p>
                  <p className="text-subtle text-xs">
                    {t("outlook_registration_connections")}: {registration.connectionCount}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant={registration.hasSecret ? "green" : "gray"}>
                    {registration.hasSecret
                      ? t("outlook_registration_secret_set")
                      : t("outlook_registration_secret_missing")}
                  </Badge>
                  <Button color="secondary" size="sm" onClick={() => openEdit(registration)}>
                    {t("edit")}
                  </Button>
                  {inUse ? (
                    <Tooltip
                      content={t("outlook_registration_in_use", { count: registration.connectionCount })}>
                      <span>
                        <Button color="destructive" size="sm" disabled>
                          {t("delete")}
                        </Button>
                      </span>
                    </Tooltip>
                  ) : (
                    <Button color="destructive" size="sm" onClick={() => setDeleting(registration)}>
                      {t("delete")}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <OutlookAppRegistrationFormDialog open={formOpen} onOpenChange={setFormOpen} registration={editing} />
      <DeleteOutlookAppRegistrationDialog registration={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}
