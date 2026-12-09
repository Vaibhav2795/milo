-- CreateEnum
CREATE TYPE "ChatDraftKind" AS ENUM ('CREATE_TRANSACTION', 'UPDATE_TRANSACTION', 'DELETE_TRANSACTION');

-- CreateEnum
CREATE TYPE "ChatDraftStatus" AS ENUM ('PROPOSED', 'CONFIRMED', 'DISCARDED', 'UNDONE');

-- AlterTable
ALTER TABLE "chat_messages" ADD COLUMN "parts" JSONB;

-- CreateTable
CREATE TABLE "chat_drafts" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "kind" "ChatDraftKind" NOT NULL,
    "status" "ChatDraftStatus" NOT NULL,
    "payload" JSONB NOT NULL,
    "transactionId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "chat_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "chat_drafts_userId_createdAt_idx" ON "chat_drafts"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "chat_drafts" ADD CONSTRAINT "chat_drafts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
