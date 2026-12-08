/*
  Warnings:

  - The primary key for the `AuditActor` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - Changed the type of `id` on the `AuditActor` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `actorId` on the `BookingAudit` table to UUID.

*/

ALTER TABLE "calcom"."BookingAudit" DROP CONSTRAINT "BookingAudit_actorId_fkey";

ALTER TABLE "calcom"."BookingAudit" ALTER COLUMN "actorId" TYPE UUID USING "actorId"::UUID;

ALTER TABLE "calcom"."AuditActor" DROP CONSTRAINT "AuditActor_pkey";

ALTER TABLE "calcom"."AuditActor" ALTER COLUMN "id" TYPE UUID USING "id"::UUID;

ALTER TABLE "calcom"."AuditActor" ADD CONSTRAINT "AuditActor_pkey" PRIMARY KEY ("id");

ALTER TABLE "calcom"."BookingAudit" ADD CONSTRAINT "BookingAudit_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "calcom"."AuditActor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
