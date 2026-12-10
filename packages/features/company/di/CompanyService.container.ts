import { createContainer } from "@calcom/features/di/di";
import { type CompanyService, moduleLoader as companyServiceModuleLoader } from "./CompanyService.module";

const companyServiceContainer = createContainer();

export function getCompanyService(): CompanyService {
  companyServiceModuleLoader.loadModule(companyServiceContainer);
  return companyServiceContainer.get<CompanyService>(companyServiceModuleLoader.token);
}
