import { describe, expect, it } from "vitest"

import { normalizeParsedBankTransaction } from "../src/modules/transaction-input/bank-sms.transaction.js"
import type { ParsedBankTransaction } from "../src/modules/transaction-input/transaction-input.types.js"

const rawInput = `Sent Rs.500.00
From HDFC Bank A/C *1111
To Blinkit
On 19/09/26
Ref 129873929712`

function parsed(overrides: Partial<ParsedBankTransaction> = {}): ParsedBankTransaction {
  return {
    type: "EXPENSE",
    amount: "500",
    currency: "INR",
    merchant: "Blinkit",
    transactionDate: new Date(Date.UTC(2026, 8, 19)),
    reference: "129873929712",
    accountLast4: "1111",
    rawInput,
    ...overrides,
  }
}

describe("normalizeParsedBankTransaction", () => {
  it("normalizes a valid expense", () => {
    expect(normalizeParsedBankTransaction(parsed())).toMatchObject({
      type: "EXPENSE",
      amount: "500.00",
      currency: "INR",
      merchant: "Blinkit",
    })
  })

  it("keeps a valid income", () => {
    expect(normalizeParsedBankTransaction(parsed({ type: "INCOME" }))?.type).toBe("INCOME")
  })

  it("normalizes a whole amount to two decimals", () => {
    expect(normalizeParsedBankTransaction(parsed({ amount: "500" }))?.amount).toBe("500.00")
  })

  it("keeps a decimal amount", () => {
    expect(normalizeParsedBankTransaction(parsed({ amount: "500.50" }))?.amount).toBe("500.50")
  })

  it.each(["0", "-500", "abc"])("rejects amount %s", (amount) => {
    expect(normalizeParsedBankTransaction(parsed({ amount }))).toBeNull()
  })

  it("rejects an invalid date", () => {
    expect(normalizeParsedBankTransaction(parsed({ transactionDate: new Date("nope") }))).toBeNull()
  })

  it("allows a missing date", () => {
    expect(normalizeParsedBankTransaction(parsed({ transactionDate: null }))?.transactionDate).toBeNull()
  })

  it("defaults a blank currency to INR", () => {
    expect(normalizeParsedBankTransaction(parsed({ currency: "  " as "INR" }))?.currency).toBe("INR")
  })

  it("trims the merchant", () => {
    expect(normalizeParsedBankTransaction(parsed({ merchant: "  Blinkit  " }))?.merchant).toBe(
      "Blinkit",
    )
  })

  it("turns an empty merchant into null", () => {
    expect(normalizeParsedBankTransaction(parsed({ merchant: "   " }))?.merchant).toBeNull()
  })

  it("trims a reference without changing its digits", () => {
    expect(normalizeParsedBankTransaction(parsed({ reference: " 614657600111. " }))?.reference).toBe(
      "614657600111",
    )
  })

  it("leaves rawInput unchanged", () => {
    expect(normalizeParsedBankTransaction(parsed())?.rawInput).toBe(rawInput)
  })

  it("rejects an invalid type", () => {
    expect(
      normalizeParsedBankTransaction(parsed({ type: "DEBIT" as ParsedBankTransaction["type"] })),
    ).toBeNull()
  })

  it("returns null instead of a partial object", () => {
    expect(normalizeParsedBankTransaction(parsed({ amount: "0" }))).toBeNull()
  })
})
