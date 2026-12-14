"use client";

import type { CompanyEventAdminDto, CompanyEventMemberOptionDto } from "@calcom/lib/dto/CompanyEventTypeDto";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { trpc } from "@calcom/trpc/react";
import { Avatar } from "@calcom/ui/components/avatar";
import { Button } from "@calcom/ui/components/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "@calcom/ui/components/dialog";
import { Checkbox } from "@calcom/ui/components/form";
import { showToast } from "@calcom/ui/components/toast";
import { useState } from "react";

function HostsForm({
  event,
  eligibleMembers,
  onClose,
}: {
  event: CompanyEventAdminDto;
  eligibleMembers: CompanyEventMemberOptionDto[];
  onClose: () => void;
}) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const [selected, setSelected] = useState<Set<number>>(() => new Set(event.hostUserIds));

  const mutation = trpc.viewer.company.setEventHosts.useMutation({
    onSuccess: async () => {
      await utils.viewer.company.listEvents.invalidate();
      showToast(t("company_event_hosts_updated"), "success");
      onClose();
    },
    onError: (err) => {
      showToast(t(err.message), "error");
    },
  });

  const toggle = (userId: number, checked: boolean) => {
    setSelected((previous) => {
      const next = new Set(previous);
      if (checked) next.add(userId);
      else next.delete(userId);
      return next;
    });
  };

  return (
    <>
      {eligibleMembers.length === 0 ? (
        <p className="text-subtle text-sm">{t("company_event_no_eligible_members")}</p>
      ) : (
        <ul className="border-subtle divide-subtle max-h-80 divide-y overflow-y-auto rounded-md border">
          {eligibleMembers.map((member) => {
            const displayName = member.name ?? member.username;
            const inputId = `company-event-host-${member.userId}`;
            return (
              <li
                key={member.userId}
                className="flex items-center gap-3 p-3"
                data-testid="company-event-host-option">
                <Checkbox
                  id={inputId}
                  checked={selected.has(member.userId)}
                  onCheckedChange={(checked) => toggle(member.userId, checked === true)}
                />
                <label htmlFor={inputId} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <Avatar size="sm" imageSrc={member.avatarUrl} alt={displayName} />
                  <span className="min-w-0">
                    <span className="text-emphasis block truncate text-sm font-medium">{displayName}</span>
                    <span className="text-subtle block truncate text-xs">{member.username}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <DialogFooter className="mt-6">
        <Button type="button" color="secondary" onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button
          type="button"
          loading={mutation.isPending}
          onClick={() => mutation.mutate({ eventTypeId: event.id, userIds: Array.from(selected) })}>
          {t("save")}
        </Button>
      </DialogFooter>
    </>
  );
}

export function CompanyEventHostsDialog({
  event,
  eligibleMembers,
  onClose,
}: {
  event: CompanyEventAdminDto | null;
  eligibleMembers: CompanyEventMemberOptionDto[];
  onClose: () => void;
}) {
  const { t } = useLocale();
  return (
    <Dialog open={event !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent enableOverflow>
        <DialogHeader title={t("company_event_hosts")} subtitle={event?.title} />
        {event && (
          <HostsForm key={event.id} event={event} eligibleMembers={eligibleMembers} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}
