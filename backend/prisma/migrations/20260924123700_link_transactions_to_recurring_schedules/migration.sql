-- AlterTable
ALTER TABLE "transactions" ADD COLUMN "recurringTransactionId" UUID,
ADD COLUMN "recurringOccurrenceDate" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "transactions_recurringTransactionId_idx" ON "transactions"("recurringTransactionId");

-- Partial unique index: NULL recurring fields stay unrestricted.
CREATE UNIQUE INDEX "transactions_recurring_occurrence_key"
ON "transactions"("recurringTransactionId", "recurringOccurrenceDate")
WHERE "recurringTransactionId" IS NOT NULL
  AND "recurringOccurrenceDate" IS NOT NULL;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_recurringTransactionId_fkey"
FOREIGN KEY ("recurringTransactionId") REFERENCES "recurring_transactions"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
