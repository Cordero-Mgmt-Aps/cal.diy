-- AlterTable: Add enabled column with DEFAULT true so existing rows get enabled=true
ALTER TABLE "calcom"."TeamFeatures" ADD COLUMN     "enabled" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable: Add enabled column with DEFAULT true so existing rows get enabled=true
ALTER TABLE "calcom"."UserFeatures" ADD COLUMN     "enabled" BOOLEAN NOT NULL DEFAULT true;

-- Remove the DEFAULT constraint so new rows must explicitly set enabled
ALTER TABLE "calcom"."TeamFeatures" ALTER COLUMN "enabled" DROP DEFAULT;
ALTER TABLE "calcom"."UserFeatures" ALTER COLUMN "enabled" DROP DEFAULT;
