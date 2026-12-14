"use client";

import type { OutlookAppRegistrationDto } from "@calcom/lib/dto/OutlookAppRegistrationDto";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { trpc } from "@calcom/trpc/react";
import { ConfirmationDialogContent, Dialog } from "@calcom/ui/components/dialog";
import { showToast } from "@calcom/ui/components/toast";

export function DeleteOutlookAppRegistrationDialog({
  registration,
  onClose,
}: {
  registration: OutlookAppRegistrationDto | null;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const utils = trpc.useUtils();

  const mutation = trpc.viewer.outlookAppRegistrations.delete.useMutation({
    onSuccess: async () => {
      await utils.viewer.outlookAppRegistrations.list.invalidate();
      showToast(t("outlook_registration_deleted"), "success");
      onClose();
    },
    onError: async (error) => {
      // The in-use error carries no count, so the row's count is used.
      const message =
        error.message === "outlook_registration_in_use"
          ? t("outlook_registration_in_use", { count: registration?.connectionCount ?? 0 })
          : t(error.message);
      await utils.viewer.outlookAppRegistrations.list.invalidate();
      showToast(message, "error");
      onClose();
    },
  });

  return (
    <Dialog open={registration !== null} onOpenChange={(open) => !open && onClose()}>
      <ConfirmationDialogContent
        variety="danger"
        title={t("outlook_registration_delete")}
        confirmBtnText={t("outlook_registration_delete")}
        loadingText={t("outlook_registration_delete")}
        isPending={mutation.isPending}
        onConfirm={() => {
          if (registration) mutation.mutate({ id: registration.id });
        }}>
        <p className="text-subtle mt-2 text-sm">
          {t("outlook_registration_delete_confirm", { name: registration?.displayName ?? "" })}
        </p>
      </ConfirmationDialogContent>
    </Dialog>
  );
}
