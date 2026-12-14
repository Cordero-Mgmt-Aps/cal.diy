import { getServerSession } from "@calcom/features/auth/lib/getServerSession";
import SettingsHeader from "@calcom/features/settings/appDir/SettingsHeader";
import { UserPermissionRole } from "@calcom/prisma/enums";
import OutlookAppRegistrationsAdminView from "@calcom/web/modules/outlook-app-registrations/views/outlook-app-registrations-admin-view";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { _generateMetadata, getTranslate } from "app/_utils";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("outlook_app_registrations"),
    (t) => t("outlook_app_registrations_description"),
    undefined,
    undefined,
    "/settings/admin/outlook-registrations"
  );

const Page = async () => {
  const session = await getServerSession({ req: buildLegacyRequest(await headers(), await cookies()) });
  if (!session?.user?.id) {
    return redirect("/auth/login");
  }
  if (session.user.role !== UserPermissionRole.ADMIN) {
    return redirect("/settings/my-account/profile");
  }

  const t = await getTranslate();
  return (
    <SettingsHeader
      title={t("outlook_app_registrations")}
      description={t("outlook_app_registrations_description")}>
      <OutlookAppRegistrationsAdminView />
    </SettingsHeader>
  );
};

export default Page;
