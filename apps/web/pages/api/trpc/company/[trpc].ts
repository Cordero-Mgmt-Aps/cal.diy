import { createNextApiHandler } from "@calcom/trpc/server/createNextApiHandler";
import { companyRouter } from "@calcom/trpc/server/routers/viewer/company/_router";

export default createNextApiHandler(companyRouter);
