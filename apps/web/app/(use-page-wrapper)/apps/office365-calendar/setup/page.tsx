import { listOutlookAppRegistrationOptions } from "@calcom/app-store/office365calendar/lib/outlookAppRegistration";
import { OUTLOOK_CONNECT_STATE_COOKIE } from "@calcom/app-store/office365calendar/lib/outlookConnect";
import { getServerSession } from "@calcom/features/auth/lib/getServerSession";
import { WEBAPP_URL } from "@calcom/lib/constants";
import { OutlookRegistrationPicker } from "@calcom/web/modules/outlook-app-registrations/components/OutlookRegistrationPicker";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { _generateMetadata } from "app/_utils";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

export const generateMetadata = async () => {
  const metadata = await _generateMetadata(
    (t) => t("outlook_registration_choose_title"),
    (t) => t("outlook_registration_choose_description"),
    undefined,
    undefined,
    "/apps/office365-calendar/setup"
  );
  return { ...metadata, robots: { index: false, follow: false } };
};

const readState = (raw: string | undefined): string | null => {
  if (!raw) return null;
  try {
    return decodeURIComponent(raw) || null;
  } catch {
    return null;
  }
};

const Page = async () => {
  const cookieStore = await cookies();
  const session = await getServerSession({ req: buildLegacyRequest(await headers(), cookieStore) });
  if (!session?.user?.id) {
    return redirect("/auth/login");
  }

  const state = readState(cookieStore.get(OUTLOOK_CONNECT_STATE_COOKIE)?.value);
  const options = state ? await listOutlookAppRegistrationOptions() : [];

  return (
    <OutlookRegistrationPicker
      options={options}
      state={state}
      backUrl={`${WEBAPP_URL}/apps/installed/calendar`}
    />
  );
};

export default Page;
