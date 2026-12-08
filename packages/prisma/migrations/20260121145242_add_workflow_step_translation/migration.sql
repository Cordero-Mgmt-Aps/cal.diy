-- CreateEnum
CREATE TYPE "calcom"."WorkflowStepAutoTranslatedField" AS ENUM ('REMINDER_BODY', 'EMAIL_SUBJECT');

-- AlterTable
ALTER TABLE "calcom"."WorkflowStep" ADD COLUMN     "autoTranslateEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "sourceLocale" TEXT;

-- CreateTable
CREATE TABLE "calcom"."WorkflowStepTranslation" (
    "uid" TEXT NOT NULL,
    "workflowStepId" INTEGER NOT NULL,
    "field" "calcom"."WorkflowStepAutoTranslatedField" NOT NULL,
    "sourceLocale" TEXT NOT NULL,
    "targetLocale" TEXT NOT NULL,
    "translatedText" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkflowStepTranslation_pkey" PRIMARY KEY ("uid")
);

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowStepTranslation_workflowStepId_field_targetLocale_key" ON "calcom"."WorkflowStepTranslation"("workflowStepId", "field", "targetLocale");

-- AddForeignKey
ALTER TABLE "calcom"."WorkflowStepTranslation" ADD CONSTRAINT "WorkflowStepTranslation_workflowStepId_fkey" FOREIGN KEY ("workflowStepId") REFERENCES "calcom"."WorkflowStep"("id") ON DELETE CASCADE ON UPDATE CASCADE;
