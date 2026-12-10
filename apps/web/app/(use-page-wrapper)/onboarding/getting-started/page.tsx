import { APP_NAME } from "@calcom/lib/constants";
import { _generateMetadata } from "app/_utils";
import { redirectToPersonalOnboarding } from "../../../../modules/onboarding/lib/redirect-to-personal-onboarding";

export const generateMetadata = async () => {
  return await _generateMetadata(
    (t) => `${APP_NAME} - ${t("getting_started")}`,
    () => "",
    true,
    undefined,
    "/onboarding/getting-started"
  );
};

const ServerPage = async () => {
  return redirectToPersonalOnboarding();
};

export default ServerPage;
