-- DropIndex
DROP INDEX "calcom"."Watchlist_type_value_organizationId_action_idx";

-- CreateIndex
CREATE INDEX "Watchlist_isGlobal_action_organizationId_type_value_idx" ON "calcom"."Watchlist"("isGlobal", "action", "organizationId", "type", "value");
