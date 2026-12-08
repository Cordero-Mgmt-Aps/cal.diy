BEGIN;
UPDATE "calcom"."Webhook"
SET "eventTriggers" = array_remove("eventTriggers", 'INSTANT_MEETING'::"calcom"."WebhookTriggerEvents")
WHERE "eventTriggers" @> ARRAY['INSTANT_MEETING']::"calcom"."WebhookTriggerEvents"[];

CREATE TYPE "calcom"."WebhookTriggerEvents_new" AS ENUM (
  'BOOKING_CREATED',
  'BOOKING_PAYMENT_INITIATED',
  'BOOKING_PAID',
  'BOOKING_RESCHEDULED',
  'BOOKING_REQUESTED',
  'BOOKING_CANCELLED',
  'BOOKING_REJECTED',
  'BOOKING_NO_SHOW_UPDATED',
  'FORM_SUBMITTED',
  'MEETING_ENDED',
  'MEETING_STARTED',
  'RECORDING_READY',
  'RECORDING_TRANSCRIPTION_GENERATED',
  'OOO_CREATED',
  'AFTER_HOSTS_CAL_VIDEO_NO_SHOW',
  'AFTER_GUESTS_CAL_VIDEO_NO_SHOW',
  'FORM_SUBMITTED_NO_EVENT',
  'DELEGATION_CREDENTIAL_ERROR',
  'WRONG_ASSIGNMENT_REPORT'
);
ALTER TABLE "calcom"."Webhook"
ALTER COLUMN "eventTriggers" TYPE "calcom"."WebhookTriggerEvents_new"[]
USING ("eventTriggers"::text::"calcom"."WebhookTriggerEvents_new"[]);
ALTER TYPE "calcom"."WebhookTriggerEvents" RENAME TO "WebhookTriggerEvents_old";
ALTER TYPE "calcom"."WebhookTriggerEvents_new" RENAME TO "WebhookTriggerEvents";
DROP TYPE "calcom"."WebhookTriggerEvents_old";
COMMIT;
