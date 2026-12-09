/*
  Warnings:

  - You are about to drop the column `pendingAuthClaimId` on the `telegram_link_challenges` table. All the data in the column will be lost.
  - You are about to drop the `pending_auth_claims` table. If the table is not empty, all the data it contains will be lost.
  - Made the column `userId` on table `telegram_link_challenges` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "pending_auth_claims" DROP CONSTRAINT "pending_auth_claims_claimedUserId_fkey";

-- DropForeignKey
ALTER TABLE "telegram_link_challenges" DROP CONSTRAINT "telegram_link_challenges_pendingAuthClaimId_fkey";

-- DropIndex
DROP INDEX "telegram_link_challenges_pendingAuthClaimId_idx";

-- AlterTable
ALTER TABLE "telegram_link_challenges" DROP COLUMN "pendingAuthClaimId",
ALTER COLUMN "userId" SET NOT NULL;

-- DropTable
DROP TABLE "pending_auth_claims";
