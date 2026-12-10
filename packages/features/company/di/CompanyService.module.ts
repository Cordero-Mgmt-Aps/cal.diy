import { bindModuleToClassOnToken, createModule, type ModuleLoader } from "@calcom/features/di/di";
import { CompanyService } from "../services/CompanyService";
import { moduleLoader as companyRepositoryModuleLoader } from "./CompanyRepository.module";
import { COMPANY_DI_TOKENS } from "./tokens";

const thisModule = createModule();
const token = COMPANY_DI_TOKENS.COMPANY_SERVICE;
const moduleToken = COMPANY_DI_TOKENS.COMPANY_SERVICE_MODULE;
const loadModule = bindModuleToClassOnToken({
  module: thisModule,
  moduleToken,
  token,
  classs: CompanyService,
  depsMap: {
    companyRepository: companyRepositoryModuleLoader,
  },
});

export const moduleLoader: ModuleLoader = {
  token,
  loadModule,
};

export type { CompanyService };
