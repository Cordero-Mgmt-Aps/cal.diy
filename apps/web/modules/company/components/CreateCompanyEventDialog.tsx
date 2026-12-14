"use client";

import {
  COMPANY_EVENT_LOCATION_TYPES,
  createCompanyEventInputSchema,
} from "@calcom/features/company/lib/companyEventSchemas";
import { WEBAPP_URL } from "@calcom/lib/constants";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { trpc } from "@calcom/trpc/react";
import { Button } from "@calcom/ui/components/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "@calcom/ui/components/dialog";
import { Label, Select, TextField } from "@calcom/ui/components/form";
import { showToast } from "@calcom/ui/components/toast";
import { useState } from "react";

type LocationType = (typeof COMPANY_EVENT_LOCATION_TYPES)[number];

const LOCATION_LABEL_KEYS: Record<LocationType, string> = {
  inPerson: "company_event_location_in_person",
  userPhone: "company_event_location_host_phone",
  phone: "company_event_location_attendee_phone",
  link: "company_event_location_link",
};

const LOCATION_FIELD_LABEL_KEYS: Record<LocationType, string | null> = {
  inPerson: "company_event_location_address",
  userPhone: "company_event_location_phone_number",
  phone: null,
  link: "company_event_location_url",
};

type FieldErrors = Partial<Record<"title" | "slug" | "length" | "location", string>>;

export function CreateCompanyEventDialog({
  open,
  onOpenChange,
  companySlug,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companySlug: string;
}) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [length, setLength] = useState("30");
  const [locationType, setLocationType] = useState<LocationType>("link");
  const [locationValue, setLocationValue] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});

  const locationOptions = COMPANY_EVENT_LOCATION_TYPES.map((type) => ({
    value: type,
    label: t(LOCATION_LABEL_KEYS[type]),
  }));

  const reset = () => {
    setTitle("");
    setSlug("");
    setLength("30");
    setLocationType("link");
    setLocationValue("");
    setErrors({});
  };

  const mutation = trpc.viewer.company.createEvent.useMutation({
    onSuccess: async () => {
      await utils.viewer.company.listEvents.invalidate();
      showToast(t("company_event_created"), "success");
      reset();
      onOpenChange(false);
    },
    onError: (err) => {
      showToast(t(err.message), "error");
    },
  });

  const buildLocation = () => {
    if (locationType === "inPerson") return { type: locationType, address: locationValue };
    if (locationType === "userPhone") return { type: locationType, hostPhoneNumber: locationValue };
    if (locationType === "link") return { type: locationType, link: locationValue };
    return { type: locationType };
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = createCompanyEventInputSchema.safeParse({
      title,
      slug,
      length: length.trim() === "" ? Number.NaN : Number(length),
      location: buildLocation(),
    });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "title" || field === "slug" || field === "length" || field === "location") {
          next[field] ??= issue.message;
        }
      }
      setErrors({ ...next, ...(next.location ? { location: "company_event_location_invalid" } : {}) });
      return;
    }
    setErrors({});
    mutation.mutate(parsed.data);
  };

  const valueLabelKey = LOCATION_FIELD_LABEL_KEYS[locationType];
  const hint = (key?: string) => (key ? t(key) : undefined);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}>
      <DialogContent enableOverflow>
        <DialogHeader title={t("company_event_create")} />
        <form onSubmit={handleSubmit} className="space-y-4">
          <TextField
            label={t("company_event_title")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            hint={hint(errors.title)}
            color={errors.title ? "warning" : undefined}
          />
          <TextField
            label={t("company_event_slug")}
            addOnLeading={`${WEBAPP_URL}/team/${companySlug}/`}
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            required
            hint={hint(errors.slug)}
            color={errors.slug ? "warning" : undefined}
          />
          <TextField
            label={t("company_event_length")}
            type="number"
            min={1}
            value={length}
            onChange={(e) => setLength(e.target.value)}
            required
            hint={hint(errors.length)}
            color={errors.length ? "warning" : undefined}
          />
          <div>
            <Label htmlFor="company-event-location">{t("company_event_location")}</Label>
            <Select
              inputId="company-event-location"
              options={locationOptions}
              value={locationOptions.find((option) => option.value === locationType)}
              onChange={(option) => {
                if (!option) return;
                setLocationType(option.value);
                setLocationValue("");
              }}
              isSearchable={false}
            />
          </div>
          {valueLabelKey && (
            <TextField
              label={t(valueLabelKey)}
              value={locationValue}
              onChange={(e) => setLocationValue(e.target.value)}
              required
              hint={hint(errors.location)}
              color={errors.location ? "warning" : undefined}
            />
          )}
          <DialogFooter className="mt-6">
            <Button type="button" color="secondary" onClick={() => onOpenChange(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {t("company_event_create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
