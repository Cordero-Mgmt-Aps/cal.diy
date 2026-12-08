-- CreateIndex
CREATE INDEX "EventType_parentId_teamId_idx" ON "calcom"."EventType"("parentId", "teamId");
