import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const migration = readFileSync(
  new URL(
    "../prisma/migrations/20260924123700_link_transactions_to_recurring_schedules/migration.sql",
    import.meta.url,
  ),
  "utf8",
)

describe("recurring occurrence database invariant", () => {
  it("keeps recurring fields nullable for manual transactions", () => {
    expect(migration).toContain('ADD COLUMN "recurringTransactionId" UUID,')
    expect(migration).toContain('ADD COLUMN "recurringOccurrenceDate" TIMESTAMP(3);')
    expect(migration).not.toMatch(/ADD COLUMN "recurringTransactionId" UUID NOT NULL/)
    expect(migration).not.toMatch(/ADD COLUMN "recurringOccurrenceDate" TIMESTAMP\(3\) NOT NULL/)
  })

  it("rejects only duplicate schedule and occurrence pairs", () => {
    expect(migration).toContain('CREATE UNIQUE INDEX "transactions_recurring_occurrence_key"')
    expect(migration).toContain(
      'ON "transactions"("recurringTransactionId", "recurringOccurrenceDate")',
    )
    expect(migration).toContain('WHERE "recurringTransactionId" IS NOT NULL')
    expect(migration).toContain('AND "recurringOccurrenceDate" IS NOT NULL')
  })

  it("keeps generated transactions when a schedule is deleted", () => {
    expect(migration).toContain("ON DELETE SET NULL")
    expect(migration).not.toContain("ON DELETE CASCADE")
  })
})
