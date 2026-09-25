import { describe, expect, it } from "vitest"

import { axisBankSmsParser } from "../src/modules/transaction-input/axis-bank.parser.js"

const parse = (text: string) => axisBankSmsParser.parse(text)

describe("Axis bank parser", () => {
  it("parses a debit", () => {
    const parsed = parse(
      "Acct XX1234 debited with INR 500.00 on 19/09/2026 for UPI transaction to Blinkit. Txn ID 123456789012",
    )

    expect(parsed).toMatchObject({
      type: "EXPENSE",
      amount: "500.00",
      merchant: "Blinkit",
      reference: "123456789012",
      accountLast4: "1234",
    })
    expect(parsed?.transactionDate?.toISOString()).toBe("2026-09-19T00:00:00.000Z")
  })

  it("parses a credit without a merchant", () => {
    expect(parse("Acct XX1234 credited with INR 500.00 through UPI.")).toMatchObject({
      type: "INCOME",
      amount: "500.00",
      merchant: null,
      reference: null,
      transactionDate: null,
      accountLast4: "1234",
    })
  })

  it("rejects a malformed amount", () => {
    expect(parse("Acct XX1234 debited with INR abc.")).toBeNull()
  })

  it("returns null for an unrelated message", () => {
    expect(parse("show my transactions")).toBeNull()
  })
})
