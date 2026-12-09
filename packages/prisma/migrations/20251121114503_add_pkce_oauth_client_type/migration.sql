-- CreateEnum
CREATE TYPE "calcom"."OAuthClientType" AS ENUM ('confidential', 'public');

-- AlterTable
ALTER TABLE "calcom"."AccessCode" ADD COLUMN     "codeChallenge" TEXT,
ADD COLUMN     "codeChallengeMethod" TEXT DEFAULT 'S256';

-- AlterTable
ALTER TABLE "calcom"."OAuthClient" ADD COLUMN     "clientType" "calcom"."OAuthClientType" NOT NULL DEFAULT 'confidential',
ALTER COLUMN "clientSecret" DROP NOT NULL;
