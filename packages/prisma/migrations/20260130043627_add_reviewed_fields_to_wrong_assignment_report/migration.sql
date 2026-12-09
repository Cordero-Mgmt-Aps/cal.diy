-- AlterTable
ALTER TABLE "calcom"."WrongAssignmentReport" ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedById" INTEGER;

-- CreateIndex
CREATE INDEX "WrongAssignmentReport_reviewedById_idx" ON "calcom"."WrongAssignmentReport"("reviewedById");

-- AddForeignKey
ALTER TABLE "calcom"."WrongAssignmentReport" ADD CONSTRAINT "WrongAssignmentReport_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "calcom"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
