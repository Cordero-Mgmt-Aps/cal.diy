/*
  Warnings:

  - Made the column `uuid` on table `users` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "calcom"."users" ALTER COLUMN "uuid" SET NOT NULL;
