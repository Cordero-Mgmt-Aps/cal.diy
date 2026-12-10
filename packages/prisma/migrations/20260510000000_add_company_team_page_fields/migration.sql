-- AlterTable
ALTER TABLE "calcom"."Team" ADD COLUMN     "isCompany" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "calcom"."Membership" ADD COLUMN     "showOnCompanyPage" BOOLEAN NOT NULL DEFAULT true;

