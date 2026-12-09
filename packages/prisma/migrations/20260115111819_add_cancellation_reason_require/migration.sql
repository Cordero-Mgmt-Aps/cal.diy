-- CreateEnum
CREATE TYPE "calcom"."CancellationReasonRequirement" AS ENUM ('MANDATORY_BOTH', 'MANDATORY_HOST_ONLY', 'MANDATORY_ATTENDEE_ONLY', 'OPTIONAL_BOTH');

-- AlterTable
ALTER TABLE "calcom"."EventType" ADD COLUMN     "requiresCancellationReason" "calcom"."CancellationReasonRequirement" DEFAULT 'MANDATORY_HOST_ONLY';
