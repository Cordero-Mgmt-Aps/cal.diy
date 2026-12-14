"use client";

import { getBookerWrapperClasses } from "@calcom/features/bookings/Booker/utils/getBookerWrapperClasses";
import type { GetBookingType } from "@calcom/features/bookings/lib/get-booking";
import type { PublicEventType } from "@calcom/features/eventtypes/lib/getPublicEvent";
import { BookerWebWrapper as Booker } from "@calcom/web/modules/bookings/components/BookerWebWrapper";
import BookingPageErrorBoundary from "@components/error/BookingPageErrorBoundary";

export type CompanyEventBookingViewProps = {
  eventData: NonNullable<PublicEventType>;
  user: string;
  slug: string;
  booking: GetBookingType | null;
  isBrandingHidden: boolean;
  isTeamEvent: boolean;
  entity: NonNullable<PublicEventType>["entity"];
  duration: number | null;
  durationConfig: number[];
  useApiV2: boolean;
  isEmbed?: boolean;
};

export function CompanyEventBookingView({
  eventData,
  user,
  slug,
  booking,
  isBrandingHidden,
  isTeamEvent,
  entity,
  duration,
  durationConfig,
  useApiV2,
  isEmbed,
}: CompanyEventBookingViewProps) {
  return (
    <BookingPageErrorBoundary>
      <main className={getBookerWrapperClasses({ isEmbed: !!isEmbed })}>
        <Booker
          eventData={eventData}
          username={user}
          eventSlug={slug}
          bookingData={booking}
          hideBranding={isBrandingHidden}
          isTeamEvent={isTeamEvent}
          entity={entity}
          duration={duration}
          durationConfig={durationConfig}
          useApiV2={useApiV2}
        />
      </main>
    </BookingPageErrorBoundary>
  );
}

export default CompanyEventBookingView;
