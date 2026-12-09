-- CreateEnum
CREATE TYPE "calcom"."SystemReportStatus" AS ENUM ('PENDING', 'BLOCKED', 'DISMISSED');

-- AlterTable
ALTER TABLE "calcom"."BookingReport" ADD COLUMN     "globalWatchlistId" UUID,
ADD COLUMN     "systemStatus" "calcom"."SystemReportStatus" NOT NULL DEFAULT 'PENDING';

-- CreateIndex
CREATE INDEX "BookingReport_globalWatchlistId_idx" ON "calcom"."BookingReport"("globalWatchlistId");

-- CreateIndex
CREATE INDEX "BookingReport_systemStatus_idx" ON "calcom"."BookingReport"("systemStatus");

-- AddForeignKey
ALTER TABLE "calcom"."BookingReport" ADD CONSTRAINT "BookingReport_globalWatchlistId_fkey" FOREIGN KEY ("globalWatchlistId") REFERENCES "calcom"."Watchlist"("id") ON DELETE SET NULL ON UPDATE CASCADE;
