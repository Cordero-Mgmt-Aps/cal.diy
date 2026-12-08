-- CreateEnum
CREATE TYPE "calcom"."BookingReportStatus" AS ENUM ('PENDING', 'DISMISSED', 'BLOCKED');

-- AlterTable
ALTER TABLE "calcom"."BookingReport" ADD COLUMN     "status" "calcom"."BookingReportStatus" NOT NULL DEFAULT 'PENDING';
