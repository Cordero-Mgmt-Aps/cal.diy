-- AlterTable
ALTER TABLE "calcom"."Credential" ADD COLUMN     "outlookAppRegistrationId" TEXT;

-- CreateTable
CREATE TABLE "calcom"."OutlookAppRegistration" (
    "id" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "tenant" TEXT NOT NULL,
    "encryptedClientSecret" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OutlookAppRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Credential_outlookAppRegistrationId_idx" ON "calcom"."Credential"("outlookAppRegistrationId");

-- AddForeignKey
ALTER TABLE "calcom"."Credential" ADD CONSTRAINT "Credential_outlookAppRegistrationId_fkey" FOREIGN KEY ("outlookAppRegistrationId") REFERENCES "calcom"."OutlookAppRegistration"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Seed the default registration from the keys stored in Apps settings
INSERT INTO "calcom"."OutlookAppRegistration" ("id","displayName","clientId","tenant","encryptedClientSecret","createdAt","updatedAt") SELECT 'default','Default',btrim("keys"->>'client_id'),'common',NULL,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP FROM "calcom"."App" WHERE "slug"='office365-calendar' AND NULLIF(btrim("keys"->>'client_id'),'') IS NOT NULL ON CONFLICT ("id") DO NOTHING;
