import { createContainer } from "@calcom/features/di/di";
import {
  type CompanyEventTypeService,
  moduleLoader as companyEventTypeServiceModuleLoader,
} from "./CompanyEventTypeService.module";

const companyEventTypeServiceContainer = createContainer();

export function getCompanyEventTypeService(): CompanyEventTypeService {
  companyEventTypeServiceModuleLoader.loadModule(companyEventTypeServiceContainer);
  return companyEventTypeServiceContainer.get<CompanyEventTypeService>(
    companyEventTypeServiceModuleLoader.token
  );
}
