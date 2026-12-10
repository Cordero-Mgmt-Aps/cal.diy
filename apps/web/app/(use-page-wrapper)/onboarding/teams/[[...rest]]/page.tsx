import { redirectToPersonalOnboarding } from "../../../../../modules/onboarding/lib/redirect-to-personal-onboarding";

export default async function ServerPage() {
  return redirectToPersonalOnboarding();
}
