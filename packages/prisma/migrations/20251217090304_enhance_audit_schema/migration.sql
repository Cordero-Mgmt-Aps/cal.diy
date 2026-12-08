/*
  Warnings:

  - A unique constraint covering the columns `[credentialId]` on the table `AuditActor` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "calcom"."AuditActor" ADD COLUMN     "credentialId" INTEGER;

-- CreateIndex
CREATE INDEX "AuditActor_credentialId_idx" ON "calcom"."AuditActor"("credentialId");

-- CreateIndex
CREATE UNIQUE INDEX "AuditActor_credentialId_key" ON "calcom"."AuditActor"("credentialId");
