-- CreateTable
CREATE TABLE "telegram_link_challenges" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "telegram_link_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "telegram_link_challenges_tokenHash_key" ON "telegram_link_challenges"("tokenHash");

-- CreateIndex
CREATE INDEX "telegram_link_challenges_userId_idx" ON "telegram_link_challenges"("userId");

-- CreateIndex
CREATE INDEX "telegram_link_challenges_expiresAt_idx" ON "telegram_link_challenges"("expiresAt");

-- AddForeignKey
ALTER TABLE "telegram_link_challenges" ADD CONSTRAINT "telegram_link_challenges_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
