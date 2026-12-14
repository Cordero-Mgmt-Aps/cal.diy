import { OutlookAppRegistrationRepository } from "@calcom/app-store/office365calendar/lib/OutlookAppRegistrationRepository";
import { bindModuleToClassOnToken, createModule, type ModuleLoader } from "@calcom/features/di/di";
import { moduleLoader as prismaModuleLoader } from "@calcom/features/di/modules/Prisma";
import { OUTLOOK_APP_REGISTRATION_DI_TOKENS } from "./tokens";

const thisModule = createModule();
const token = OUTLOOK_APP_REGISTRATION_DI_TOKENS.OUTLOOK_APP_REGISTRATION_REPOSITORY;
const moduleToken = OUTLOOK_APP_REGISTRATION_DI_TOKENS.OUTLOOK_APP_REGISTRATION_REPOSITORY_MODULE;
const loadModule = bindModuleToClassOnToken({
  module: thisModule,
  moduleToken,
  token,
  classs: OutlookAppRegistrationRepository,
  dep: prismaModuleLoader,
});

export const moduleLoader: ModuleLoader = {
  token,
  loadModule,
};

export type { OutlookAppRegistrationRepository };
