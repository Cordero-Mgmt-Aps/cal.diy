"use client";

import { useDebounce } from "@calcom/lib/hooks/useDebounce";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { trpc } from "@calcom/trpc/react";
import { Avatar } from "@calcom/ui/components/avatar";
import { Button } from "@calcom/ui/components/button";
import { TextField } from "@calcom/ui/components/form";
import { showToast } from "@calcom/ui/components/toast";
import { useState } from "react";

export function AddCompanyMember() {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const [text, setText] = useState("");
  const debounced = useDebounce(text, 300);
  const search = debounced.trim();
  const enabled = text.trim().length > 0 && search.length > 0;

  const { data: results, isPending } = trpc.viewer.company.searchUsers.useQuery({ search }, { enabled });

  const addMember = trpc.viewer.company.addMember.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.viewer.company.get.invalidate(),
        utils.viewer.company.searchUsers.invalidate(),
      ]);
      showToast(t("company_member_added"), "success");
    },
    onError: (err) => {
      showToast(t(err.message), "error");
    },
  });

  return (
    <div className="space-y-3" data-testid="add-company-member">
      <TextField
        name="company-user-search"
        label={t("company_add_member")}
        placeholder={t("company_search_users_placeholder")}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {enabled && !isPending && results && results.length === 0 && (
        <p className="text-subtle text-sm">{t("no_results")}</p>
      )}
      {enabled && results && results.length > 0 && (
        <ul className="border-subtle divide-subtle divide-y rounded-md border">
          {results.map((user) => (
            <li key={user.id} className="flex items-center justify-between gap-3 p-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar size="sm" imageSrc={user.avatarUrl} alt={user.name ?? user.email} />
                <div className="min-w-0">
                  <p className="text-emphasis truncate text-sm font-medium">{user.name ?? user.username}</p>
                  <p className="text-subtle truncate text-xs">
                    {[user.username, user.email].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </div>
              <Button
                color="secondary"
                size="sm"
                loading={addMember.isPending && addMember.variables?.userId === user.id}
                onClick={() => addMember.mutate({ userId: user.id })}>
                {t("add")}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
