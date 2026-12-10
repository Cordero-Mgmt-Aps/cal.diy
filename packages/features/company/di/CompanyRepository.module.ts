import { bindModuleToClassOnToken, createModule, type ModuleLoader } from "@calcom/features/di/di";
import { moduleLoader as prismaModuleLoader } from "@calcom/features/di/modules/Prisma";
import { CompanyRepository } from "../repositories/CompanyRepository";
import { COMPANY_DI_TOKENS } from "./tokens";

const thisModule = createModule();
const token = COMPANY_DI_TOKENS.COMPANY_REPOSITORY;
const moduleToken = COMPANY_DI_TOKENS.COMPANY_REPOSITORY_MODULE;
const loadModule = bindModuleToClassOnToken({
  module: thisModule,
  moduleToken,
  token,
  classs: CompanyRepository,
  dep: prismaModuleLoader,
});

export const moduleLoader: ModuleLoader = {
  token,
  loadModule,
};

export type { CompanyRepository };
