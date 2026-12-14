import { bindModuleToClassOnToken, createModule, type ModuleLoader } from "@calcom/features/di/di";
import { CompanyEventTypeService } from "../services/CompanyEventTypeService";
import { moduleLoader as companyEventTypeRepositoryModuleLoader } from "./CompanyEventTypeRepository.module";
import { moduleLoader as companyRepositoryModuleLoader } from "./CompanyRepository.module";
import { COMPANY_DI_TOKENS } from "./tokens";

const thisModule = createModule();
const token = COMPANY_DI_TOKENS.COMPANY_EVENT_TYPE_SERVICE;
const moduleToken = COMPANY_DI_TOKENS.COMPANY_EVENT_TYPE_SERVICE_MODULE;
const loadModule = bindModuleToClassOnToken({
  module: thisModule,
  moduleToken,
  token,
  classs: CompanyEventTypeService,
  depsMap: {
    companyRepository: companyRepositoryModuleLoader,
    companyEventTypeRepository: companyEventTypeRepositoryModuleLoader,
  },
});

export const moduleLoader: ModuleLoader = {
  token,
  loadModule,
};

export type { CompanyEventTypeService };
