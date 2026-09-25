CREATE TYPE "PendingActionType" AS ENUM ('TRANSACTION_DISAMBIGUATION');

CREATE TABLE "pending_actions" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "type" "PendingActionType" NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pending_actions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "pending_actions_userId_chatId_idx" ON "pending_actions"("userId", "chatId");

CREATE UNIQUE INDEX "pending_actions_userId_chatId_type_key" ON "pending_actions"("userId", "chatId", "type");

ALTER TABLE "pending_actions" ADD CONSTRAINT "pending_actions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
