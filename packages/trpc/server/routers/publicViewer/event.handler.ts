import { toPublicEventResponse } from "@calcom/features/company/lib/publicEventResponse";
import { EventRepository } from "@calcom/features/eventtypes/repositories/EventRepository";
import type { TEventInputSchema } from "./event.schema";

interface EventHandlerOptions {
  input: TEventInputSchema;
  userId?: number;
}

export const eventHandler = async ({ input, userId }: EventHandlerOptions) => {
  const event = await EventRepository.getPublicEvent(input, userId);
  if (!event) return event;
  return await toPublicEventResponse(event);
};

export default eventHandler;
