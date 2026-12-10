"use client";

import { updateCompanyInputSchema } from "@calcom/features/company/lib/companySchemas";
import { DEFAULT_DARK_BRAND_COLOR, DEFAULT_LIGHT_BRAND_COLOR, WEBAPP_URL } from "@calcom/lib/constants";
import { getPlaceholderAvatar } from "@calcom/lib/defaultAvatarImage";
import type { CompanyDto } from "@calcom/lib/dto/CompanyDto";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { trpc } from "@calcom/trpc/react";
import { Avatar } from "@calcom/ui/components/avatar";
import { Button } from "@calcom/ui/components/button";
import { ColorPicker, Form, TextField } from "@calcom/ui/components/form";
import { ImageUploader } from "@calcom/ui/components/image-uploader";
import { showToast } from "@calcom/ui/components/toast";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";

type CompanyDetailsFormValues = z.input<typeof updateCompanyInputSchema>;

type CompanyDetailsFormProps = {
  company: CompanyDto;
};

export function CompanyDetailsForm({ company }: CompanyDetailsFormProps) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const form = useForm<CompanyDetailsFormValues>({
    resolver: zodResolver(updateCompanyInputSchema),
    defaultValues: {
      name: company.name,
      slug: company.slug,
      brandColor: company.brandColor,
      darkBrandColor: company.darkBrandColor,
    },
  });
  const { errors, isDirty } = form.formState;

  // Only a data URL (new upload) or null (removal) is tracked; the stored logo is never re-sent.
  const logoPreview = form.watch("logo");
  const displayedLogo = logoPreview === undefined ? company.logoUrl : logoPreview;

  const mutation = trpc.viewer.company.update.useMutation({
    onSuccess: async (updated) => {
      await utils.viewer.company.get.invalidate();
      form.reset({
        name: updated.name,
        slug: updated.slug,
        brandColor: updated.brandColor,
        darkBrandColor: updated.darkBrandColor,
      });
      showToast(t("company_updated"), "success");
    },
    onError: (err) => {
      showToast(t(err.message), "error");
    },
  });

  const useDefaultColors = () => {
    form.setValue("brandColor", null, { shouldDirty: true });
    form.setValue("darkBrandColor", null, { shouldDirty: true });
  };

  return (
    <Form
      form={form}
      handleSubmit={(values) => {
        const { logo, ...rest } = values;
        mutation.mutate({ ...rest, ...(logo !== undefined ? { logo } : {}) } as z.output<
          typeof updateCompanyInputSchema
        >);
      }}
      className="border-subtle space-y-6 rounded-b-xl border border-t-0 p-6">
      <TextField
        label={t("company_name")}
        {...form.register("name")}
        required
        hint={errors.name?.message ? t(errors.name.message) : undefined}
        color={errors.name ? "warning" : undefined}
      />
      <TextField
        label={t("company_slug")}
        addOnLeading={`${WEBAPP_URL}/team/`}
        {...form.register("slug")}
        required
        hint={errors.slug?.message ? t(errors.slug.message) : undefined}
        color={errors.slug ? "warning" : undefined}
      />

      <div>
        <p className="text-default mb-2 block font-medium text-sm">{t("company_logo")}</p>
        <div className="flex items-center gap-4">
          <Avatar
            alt={company.name}
            size="lg"
            imageSrc={getPlaceholderAvatar(displayedLogo, form.watch("name") ?? company.name)}
          />
          <div className="flex gap-2">
            <ImageUploader
              target="logo"
              id="company-logo-upload"
              buttonMsg={t("upload_logo")}
              imageSrc={displayedLogo ?? undefined}
              handleAvatarChange={(newLogo) => form.setValue("logo", newLogo, { shouldDirty: true })}
              triggerButtonColor="secondary"
            />
            {displayedLogo ? (
              <Button
                type="button"
                color="minimal"
                onClick={() => form.setValue("logo", null, { shouldDirty: true })}>
                {t("remove_logo")}
              </Button>
            ) : null}
          </div>
        </div>
        {errors.logo?.message ? <p className="text-error mt-2 text-sm">{t(errors.logo.message)}</p> : null}
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <Controller
          name="brandColor"
          control={form.control}
          render={({ field: { value, onChange } }) => (
            <div>
              <p className="text-default mb-2 block font-medium text-sm">{t("light_brand_color")}</p>
              <ColorPicker
                key={`light-${value ?? "default"}`}
                defaultValue={value ?? DEFAULT_LIGHT_BRAND_COLOR}
                resetDefaultValue={DEFAULT_LIGHT_BRAND_COLOR}
                onChange={onChange}
              />
              {errors.brandColor?.message ? (
                <p className="text-error mt-2 text-sm">{t(errors.brandColor.message)}</p>
              ) : null}
            </div>
          )}
        />
        <Controller
          name="darkBrandColor"
          control={form.control}
          render={({ field: { value, onChange } }) => (
            <div>
              <p className="text-default mb-2 block font-medium text-sm">{t("dark_brand_color")}</p>
              <ColorPicker
                key={`dark-${value ?? "default"}`}
                defaultValue={value ?? DEFAULT_DARK_BRAND_COLOR}
                resetDefaultValue={DEFAULT_DARK_BRAND_COLOR}
                onChange={onChange}
              />
              {errors.darkBrandColor?.message ? (
                <p className="text-error mt-2 text-sm">{t(errors.darkBrandColor.message)}</p>
              ) : null}
            </div>
          )}
        />
      </div>

      <div className="flex gap-2">
        <Button type="button" color="secondary" onClick={useDefaultColors}>
          {t("company_use_default_colors")}
        </Button>
        <Button type="submit" disabled={!isDirty} loading={mutation.isPending}>
          {t("save")}
        </Button>
      </div>
    </Form>
  );
}
