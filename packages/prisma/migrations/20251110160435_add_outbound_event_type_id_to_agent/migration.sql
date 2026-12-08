-- AlterTable
ALTER TABLE "calcom"."Agent" ADD COLUMN     "outboundEventTypeId" INTEGER;

-- CreateIndex
CREATE INDEX "Agent_outboundEventTypeId_idx" ON "calcom"."Agent"("outboundEventTypeId");
