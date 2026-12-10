"use client";

import type { CompanyMemberDto } from "@calcom/lib/dto/CompanyDto";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { trpc } from "@calcom/trpc/react";
import { Avatar } from "@calcom/ui/components/avatar";
import { Badge } from "@calcom/ui/components/badge";
import { Button } from "@calcom/ui/components/button";
import { ConfirmationDialogContent, Dialog } from "@calcom/ui/components/dialog";
import { Switch } from "@calcom/ui/components/form";
import { showToast } from "@calcom/ui/components/toast";
import { useState } from "react";
import { AddCompanyMember } from "./AddCompanyMember";

export function CompanyMembersSection({ members }: { members: CompanyMemberDto[] }) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const [memberToRemove, setMemberToRemove] = useState<CompanyMemberDto | null>(null);

  const setVisibility = trpc.viewer.company.setMemberVisibility.useMutation({
    onSuccess: async () => {
      await utils.viewer.company.get.invalidate();
      showToast(t("company_visibility_updated"), "success");
    },
    onError: (err) => {
      showToast(t(err.message), "error");
    },
  });

  const removeMember = trpc.viewer.company.removeMember.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.viewer.company.get.invalidate(),
        utils.viewer.company.searchUsers.invalidate(),
      ]);
      showToast(t("company_member_removed"), "success");
    },
    onError: (err) => {
      showToast(t(err.message), "error");
    },
  });

  return (
    <section className="border-subtle space-y-4 rounded-xl border p-6" data-testid="company-members-section">
      <h2 className="text-emphasis text-base font-semibold">{t("members")}</h2>
      <AddCompanyMember />
      {members.length === 0 ? (
        <p className="text-subtle text-sm">{t("company_no_members")}</p>
      ) : (
        <ul className="border-subtle divide-subtle divide-y rounded-md border">
          {members.map((member) => {
            const displayName = member.name ?? member.username ?? member.email;
            return (
              <li
                key={member.userId}
                className="flex flex-wrap items-center justify-between gap-3 p-3"
                data-testid="company-member-row">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar size="sm" imageSrc={member.avatarUrl} alt={displayName} />
                  <div className="min-w-0">
                    <p className="text-emphasis truncate text-sm font-medium">{displayName}</p>
                    <p className="text-subtle truncate text-xs">
                      {[member.username, member.email].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {!member.showOnCompanyPage && <Badge variant="gray">{t("hidden")}</Badge>}
                </div>
                <div className="flex items-center gap-3">
                  <Switch
                    label={t("company_show_on_page")}
                    checked={member.showOnCompanyPage}
                    disabled={setVisibility.isPending}
                    onCheckedChange={(checked) =>
                      setVisibility.mutate({ userId: member.userId, showOnCompanyPage: checked })
                    }
                  />
                  <Button color="destructive" size="sm" onClick={() => setMemberToRemove(member)}>
                    {t("remove_member")}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={memberToRemove !== null} onOpenChange={(open) => !open && setMemberToRemove(null)}>
        <ConfirmationDialogContent
          variety="danger"
          title={t("confirm_remove_member")}
          confirmBtnText={t("remove_member")}
          loadingText={t("remove_member")}
          isPending={removeMember.isPending}
          onConfirm={() => {
            if (memberToRemove) removeMember.mutate({ userId: memberToRemove.userId });
            setMemberToRemove(null);
          }}>
          <p className="text-subtle mt-2 text-sm">
            {t("company_remove_member_confirmation", {
              name: memberToRemove?.name ?? memberToRemove?.username ?? memberToRemove?.email ?? "",
            })}
          </p>
        </ConfirmationDialogContent>
      </Dialog>
    </section>
  );
}
