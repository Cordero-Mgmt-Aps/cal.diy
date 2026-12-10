"use client";

import { createCompanyInputSchema } from "@calcom/features/company/lib/companySchemas";
import { WEBAPP_URL } from "@calcom/lib/constants";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { trpc } from "@calcom/trpc/react";
import { Button } from "@calcom/ui/components/button";
import { Form, TextField } from "@calcom/ui/components/form";
import { showToast } from "@calcom/ui/components/toast";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { z } from "zod";

type CreateCompanyFormValues = z.input<typeof createCompanyInputSchema>;

export function CreateCompanyForm() {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const form = useForm<CreateCompanyFormValues>({
    resolver: zodResolver(createCompanyInputSchema),
    defaultValues: { name: "", slug: "" },
  });
  const { errors } = form.formState;

  const mutation = trpc.viewer.company.create.useMutation({
    onSuccess: async () => {
      await utils.viewer.company.get.invalidate();
      showToast(t("company_created"), "success");
    },
    onError: (err) => {
      showToast(t(err.message), "error");
    },
  });

  return (
    <Form
      form={form}
      handleSubmit={(values) => mutation.mutate(values as z.output<typeof createCompanyInputSchema>)}
      className="border-subtle space-y-4 rounded-b-xl border border-t-0 p-6">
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
      <Button type="submit" loading={mutation.isPending}>
        {t("company_create")}
      </Button>
    </Form>
  );
}
