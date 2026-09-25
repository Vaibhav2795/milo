import { describe, expect, it } from "vitest"

import { sbiBankSmsParser } from "../src/modules/transaction-input/sbi-bank.parser.js"

const parse = (text: string) => sbiBankSmsParser.parse(text)

describe("SBI bank parser", () => {
  it("parses a debit", () => {
    const parsed = parse(
      "Dear UPI User, A/C XX1234 debited by Rs 500.00 on 19-09-26 to Blinkit. UTR 998877665544",
    )

    expect(parsed).toMatchObject({
      type: "EXPENSE",
      amount: "500.00",
      merchant: "Blinkit",
      reference: "998877665544",
      accountLast4: "1234",
    })
    expect(parsed?.transactionDate?.toISOString()).toBe("2026-09-19T00:00:00.000Z")
  })

  it("parses a credit without a merchant", () => {
    expect(
      parse("Your A/C XX1234 credited with Rs 500.00 on 19-09-26 via UPI."),
    ).toMatchObject({
      type: "INCOME",
      amount: "500.00",
      merchant: null,
      reference: null,
      accountLast4: "1234",
    })
  })

  it("rejects a malformed amount", () => {
    expect(parse("Dear UPI User, A/C XX1234 debited by Rs.abc.")).toBeNull()
  })

  it("returns null for an unrelated message", () => {
    expect(parse("I paid 500 to Blinkit")).toBeNull()
  })
})
