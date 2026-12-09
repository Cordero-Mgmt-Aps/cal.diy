-- AlterTable
ALTER TABLE "calcom"."Team" ADD COLUMN     "autoOptInFeatures" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "calcom"."users" ADD COLUMN     "autoOptInFeatures" BOOLEAN NOT NULL DEFAULT false;
