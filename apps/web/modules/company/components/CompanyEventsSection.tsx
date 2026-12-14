"use client";

import type { CompanyEventAdminDto } from "@calcom/lib/dto/CompanyEventTypeDto";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { trpc } from "@calcom/trpc/react";
import { Badge } from "@calcom/ui/components/badge";
import { Button } from "@calcom/ui/components/button";
import { ConfirmationDialogContent, Dialog } from "@calcom/ui/components/dialog";
import { SkeletonText } from "@calcom/ui/components/skeleton";
import { showToast } from "@calcom/ui/components/toast";
import { useState } from "react";
import { CompanyEventHostsDialog } from "./CompanyEventHostsDialog";
import { CreateCompanyEventDialog } from "./CreateCompanyEventDialog";

export function CompanyEventsSection({ companySlug }: { companySlug: string }) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const { data, isPending, error } = trpc.viewer.company.listEvents.useQuery();
  const [createOpen, setCreateOpen] = useState(false);
  const [hostsEvent, setHostsEvent] = useState<CompanyEventAdminDto | null>(null);
  const [eventToDelete, setEventToDelete] = useState<CompanyEventAdminDto | null>(null);

  const deleteEvent = trpc.viewer.company.deleteEvent.useMutation({
    onSuccess: async () => {
      await utils.viewer.company.listEvents.invalidate();
      showToast(t("company_event_deleted"), "success");
    },
    onError: (err) => {
      showToast(t(err.message), "error");
    },
  });

  const events = data?.events ?? [];

  return (
    <section className="border-subtle space-y-4 rounded-xl border p-6" data-testid="company-events-section">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-emphasis text-base font-semibold">{t("company_events")}</h2>
          <p className="text-subtle text-sm">{t("company_events_description")}</p>
        </div>
        <Button color="secondary" StartIcon="plus" onClick={() => setCreateOpen(true)}>
          {t("company_event_create")}
        </Button>
      </div>

      {isPending ? (
        <SkeletonText className="h-8 w-full" />
      ) : error ? (
        <p className="text-error text-sm">{t(error.message)}</p>
      ) : events.length === 0 ? (
        <p className="text-subtle text-sm">{t("company_events_empty")}</p>
      ) : (
        <ul className="border-subtle divide-subtle divide-y rounded-md border">
          {events.map((event) => (
            <li
              key={event.id}
              className="flex flex-wrap items-center justify-between gap-3 p-3"
              data-testid="company-event-row">
              <div className="flex min-w-0 flex-wrap items-center gap-3">
                <p className="text-emphasis truncate text-sm font-medium">{event.title}</p>
                <span className="text-subtle text-xs">
                  {t("company_event_duration", { length: event.length })}
                </span>
                {event.hostUserIds.length === 0 ? (
                  <Badge variant="orange">{t("company_event_no_hosts")}</Badge>
                ) : (
                  <span className="text-subtle text-xs">
                    {t("company_event_host_count", { count: event.hostUserIds.length })}
                  </span>
                )}
                {event.hidden && <Badge variant="gray">{t("hidden")}</Badge>}
              </div>
              <div className="flex items-center gap-2">
                <Button color="secondary" size="sm" href={`/event-types/${event.id}?tabName=setup`}>
                  {t("edit")}
                </Button>
                <Button color="secondary" size="sm" onClick={() => setHostsEvent(event)}>
                  {t("company_event_manage_hosts")}
                </Button>
                <Button color="destructive" size="sm" onClick={() => setEventToDelete(event)}>
                  {t("delete")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <CreateCompanyEventDialog open={createOpen} onOpenChange={setCreateOpen} companySlug={companySlug} />
      <CompanyEventHostsDialog
        event={hostsEvent}
        eligibleMembers={data?.eligibleMembers ?? []}
        onClose={() => setHostsEvent(null)}
      />

      <Dialog open={eventToDelete !== null} onOpenChange={(open) => !open && setEventToDelete(null)}>
        <ConfirmationDialogContent
          variety="danger"
          title={t("delete")}
          confirmBtnText={t("delete")}
          loadingText={t("delete")}
          isPending={deleteEvent.isPending}
          onConfirm={() => {
            if (eventToDelete) deleteEvent.mutate({ eventTypeId: eventToDelete.id });
            setEventToDelete(null);
          }}>
          <p className="text-subtle mt-2 text-sm">
            {t("company_event_delete_confirmation", { title: eventToDelete?.title ?? "" })}
          </p>
        </ConfirmationDialogContent>
      </Dialog>
    </section>
  );
}
