-- AlterTable
ALTER TABLE "telegram_link_challenges" ADD COLUMN     "pendingAuthClaimId" UUID,
ALTER COLUMN "userId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "pending_auth_claims" (
    "id" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "provider" "AuthProvider" NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "claimedUserId" UUID,
    "sessionIssuedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_auth_claims_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pending_auth_claims_tokenHash_key" ON "pending_auth_claims"("tokenHash");

-- CreateIndex
CREATE INDEX "pending_auth_claims_expiresAt_idx" ON "pending_auth_claims"("expiresAt");

-- CreateIndex
CREATE INDEX "pending_auth_claims_provider_providerAccountId_idx" ON "pending_auth_claims"("provider", "providerAccountId");

-- CreateIndex
CREATE INDEX "telegram_link_challenges_pendingAuthClaimId_idx" ON "telegram_link_challenges"("pendingAuthClaimId");

-- AddForeignKey
ALTER TABLE "pending_auth_claims" ADD CONSTRAINT "pending_auth_claims_claimedUserId_fkey" FOREIGN KEY ("claimedUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "telegram_link_challenges" ADD CONSTRAINT "telegram_link_challenges_pendingAuthClaimId_fkey" FOREIGN KEY ("pendingAuthClaimId") REFERENCES "pending_auth_claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "telegram_link_challenges" ADD CONSTRAINT "telegram_link_challenges_owner_check" CHECK (
  ("userId" IS NOT NULL AND "pendingAuthClaimId" IS NULL)
  OR
  ("userId" IS NULL AND "pendingAuthClaimId" IS NOT NULL)
);
