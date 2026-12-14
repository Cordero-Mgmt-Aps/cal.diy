import { createNextApiHandler } from "@calcom/trpc/server/createNextApiHandler";
import { outlookAppRegistrationsRouter } from "@calcom/trpc/server/routers/viewer/outlookAppRegistrations/_router";

export default createNextApiHandler(outlookAppRegistrationsRouter);
