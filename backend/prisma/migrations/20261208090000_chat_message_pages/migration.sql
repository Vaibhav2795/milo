-- Chat history loads newest first, a page at a time.
DROP INDEX IF EXISTS "chat_messages_conversationId_idx";
CREATE INDEX "chat_messages_conversationId_createdAt_idx" ON "chat_messages"("conversationId", "createdAt");
