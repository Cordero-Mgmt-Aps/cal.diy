"use client";

import { useLocale } from "@calcom/lib/hooks/useLocale";
import { Button } from "@calcom/ui/components/button";
import { showToast } from "@calcom/ui/components/toast";
import { useState } from "react";

type Option = { id: string; displayName: string };

type Props = {
  options: Option[];
  /** Original connect state; null when the connect request cookie is missing or expired. */
  state: string | null;
  backUrl: string;
};

export const OutlookRegistrationPicker = ({ options, state, backUrl }: Props) => {
  const { t } = useLocale();
  const [selectedId, setSelectedId] = useState(options[0]?.id ?? "");
  const [isLoading, setIsLoading] = useState(false);

  const onContinue = async () => {
    if (state === null || !selectedId) return;
    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/integrations/office365calendar/add?state=${encodeURIComponent(state)}&registrationId=${encodeURIComponent(selectedId)}`
      );
      const json: { url?: string; message?: string } = await res.json().catch(() => ({}));
      if (res.ok && json.url) {
        window.location.href = json.url;
        return;
      }
      showToast(t(json.message ?? "outlook_registration_invalid"), "error");
    } catch {
      showToast(t("outlook_registration_invalid"), "error");
    }
    setIsLoading(false);
  };

  const renderBody = () => {
    if (state === null) {
      return (
        <>
          <p className="text-default text-sm">{t("outlook_registration_choose_expired")}</p>
          <Button href="/apps/office365-calendar" className="mt-4">
            {t("outlook_registration_choose_title")}
          </Button>
        </>
      );
    }
    if (options.length === 0) {
      return (
        <>
          <p className="text-default text-sm">{t("outlook_registration_none")}</p>
          <Button href={backUrl} color="secondary" className="mt-4">
            {t("cancel")}
          </Button>
        </>
      );
    }
    return (
      <>
        <fieldset className="space-y-2">
          <legend className="sr-only">{t("outlook_registration_choose_title")}</legend>
          {options.map((option) => (
            <label
              key={option.id}
              className="border-subtle flex cursor-pointer items-center gap-3 rounded-md border p-3">
              <input
                type="radio"
                name="outlook-registration"
                value={option.id}
                checked={selectedId === option.id}
                onChange={() => setSelectedId(option.id)}
              />
              <span className="text-emphasis text-sm font-medium">{option.displayName}</span>
            </label>
          ))}
        </fieldset>
        <div className="mt-6 flex justify-end gap-2">
          <Button href={backUrl} color="secondary">
            {t("cancel")}
          </Button>
          <Button type="button" loading={isLoading} onClick={onContinue}>
            {t("outlook_registration_continue")}
          </Button>
        </div>
      </>
    );
  };

  return (
    <div className="mx-auto mt-10 max-w-md px-4">
      <div className="bg-default border-subtle rounded-md border p-6">
        <h1 className="text-emphasis text-lg font-semibold">{t("outlook_registration_choose_title")}</h1>
        <p className="text-subtle mb-4 mt-1 text-sm">{t("outlook_registration_choose_description")}</p>
        {renderBody()}
      </div>
    </div>
  );
};
