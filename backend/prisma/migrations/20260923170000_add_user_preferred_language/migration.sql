-- CreateEnum
CREATE TYPE "PreferredLanguage" AS ENUM ('ENGLISH', 'HINDI', 'HINGLISH');

-- AlterTable
ALTER TABLE "users" ADD COLUMN "preferredLanguage" "PreferredLanguage";
