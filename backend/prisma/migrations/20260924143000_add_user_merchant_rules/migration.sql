CREATE TABLE "user_merchant_rules" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "merchantPattern" TEXT NOT NULL,
    "canonicalMerchant" TEXT NOT NULL,
    "categoryId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_merchant_rules_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "user_merchant_rules_userId_idx" ON "user_merchant_rules"("userId");

CREATE INDEX "user_merchant_rules_userId_merchantPattern_idx" ON "user_merchant_rules"("userId", "merchantPattern");

CREATE UNIQUE INDEX "user_merchant_rules_userId_merchantPattern_key" ON "user_merchant_rules"("userId", "merchantPattern");

ALTER TABLE "user_merchant_rules" ADD CONSTRAINT "user_merchant_rules_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_merchant_rules" ADD CONSTRAINT "user_merchant_rules_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
