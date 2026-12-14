import { bindModuleToClassOnToken, createModule, type ModuleLoader } from "@calcom/features/di/di";
import { OutlookAppRegistrationService } from "../services/OutlookAppRegistrationService";
import { moduleLoader as outlookAppRegistrationRepositoryModuleLoader } from "./OutlookAppRegistrationRepository.module";
import { OUTLOOK_APP_REGISTRATION_DI_TOKENS } from "./tokens";

const thisModule = createModule();
const token = OUTLOOK_APP_REGISTRATION_DI_TOKENS.OUTLOOK_APP_REGISTRATION_SERVICE;
const moduleToken = OUTLOOK_APP_REGISTRATION_DI_TOKENS.OUTLOOK_APP_REGISTRATION_SERVICE_MODULE;
const loadModule = bindModuleToClassOnToken({
  module: thisModule,
  moduleToken,
  token,
  classs: OutlookAppRegistrationService,
  depsMap: {
    outlookAppRegistrationRepository: outlookAppRegistrationRepositoryModuleLoader,
  },
});

export const moduleLoader: ModuleLoader = {
  token,
  loadModule,
};

export type { OutlookAppRegistrationService };
