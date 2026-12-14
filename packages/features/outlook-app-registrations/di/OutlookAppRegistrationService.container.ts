import { createContainer } from "@calcom/features/di/di";
import {
  type OutlookAppRegistrationService,
  moduleLoader as outlookAppRegistrationServiceModuleLoader,
} from "./OutlookAppRegistrationService.module";

const outlookAppRegistrationServiceContainer = createContainer();

export function getOutlookAppRegistrationService(): OutlookAppRegistrationService {
  outlookAppRegistrationServiceModuleLoader.loadModule(outlookAppRegistrationServiceContainer);
  return outlookAppRegistrationServiceContainer.get<OutlookAppRegistrationService>(
    outlookAppRegistrationServiceModuleLoader.token
  );
}
