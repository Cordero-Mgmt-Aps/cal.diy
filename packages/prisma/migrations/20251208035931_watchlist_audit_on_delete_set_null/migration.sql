-- DropForeignKey
ALTER TABLE "calcom"."WatchlistAudit" DROP CONSTRAINT "WatchlistAudit_watchlistId_fkey";

-- AlterTable
ALTER TABLE "calcom"."WatchlistAudit" ALTER COLUMN "watchlistId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "calcom"."WatchlistAudit" ADD CONSTRAINT "WatchlistAudit_watchlistId_fkey" FOREIGN KEY ("watchlistId") REFERENCES "calcom"."Watchlist"("id") ON DELETE SET NULL ON UPDATE CASCADE;
