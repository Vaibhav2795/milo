import { describe, expect, it } from "vitest"

import { iciciBankSmsParser } from "../src/modules/transaction-input/icici-bank.parser.js"

const parse = (text: string) => iciciBankSmsParser.parse(text)

const debit =
  "Dear Customer, your A/c XX1234 has been debited by Rs.500.00 on 19-09-2026 for UPI transaction to Blinkit. UPI Ref No: 614657600111"

describe("ICICI bank parser", () => {
  it("parses a debit", () => {
    expect(parse(debit)).toMatchObject({
      type: "EXPENSE",
      amount: "500.00",
      merchant: "Blinkit",
      reference: "614657600111",
      accountLast4: "1234",
    })
    expect(parse(debit)?.transactionDate?.toISOString()).toBe("2026-09-19T00:00:00.000Z")
  })

  it("parses a credit", () => {
    const parsed = parse(
      "Dear Customer, your A/c XX1234 has been credited with Rs.500.00 on 19-09-2026 via UPI from Rahul.",
    )

    expect(parsed).toMatchObject({
      type: "INCOME",
      amount: "500.00",
      merchant: "Rahul",
      accountLast4: "1234",
      reference: null,
    })
  })

  it("allows missing optional fields", () => {
    expect(
      parse("Dear Customer, your A/c XX1234 has been debited by Rs.500.00."),
    ).toMatchObject({
      merchant: null,
      reference: null,
      transactionDate: null,
    })
  })

  it("rejects a malformed amount", () => {
    expect(
      parse("Dear Customer, your A/c XX1234 has been debited by Rs.abc on 19-09-2026."),
    ).toBeNull()
  })

  it("returns null for an unrelated message", () => {
    expect(parse("spent 500 on Blinkit")).toBeNull()
  })

  it("does not treat an ICICI credit-card payment as income", () => {
    const text =
      "Payment of Rs 81,177.00 has been received on your ICICI Bank Credit Card through Bharat Bill Payment System on 29-APR-25."

    expect(parse(text)).toBeNull()
    expect(parse(text)?.type).not.toBe("INCOME")
  })

  it("parses a real ICICI account debit as an expense", () => {
    const parsed = parse(
      "ICICI Bank Acct XX944 debited for Rs 800.00 on 28-Feb-23; Google India Di credited. UPI:305938344343.",
    )

    expect(parsed).toMatchObject({
      type: "EXPENSE",
      amount: "800.00",
      accountLast4: "944",
      merchant: "Google India Di",
      reference: "305938344343",
    })
    expect(parsed?.transactionDate?.toISOString()).toBe("2023-02-28T00:00:00.000Z")
  })

  it("reads a month-name date and a UPI reference", () => {
    const parsed = parse(
      "Dear Customer, your A/c XX1234 has been debited by Rs.500.00 on 29-APR-25. UPI Ref: 305938344343",
    )

    expect(parsed?.type).toBe("EXPENSE")
    expect(parsed?.transactionDate?.toISOString()).toBe("2025-04-29T00:00:00.000Z")
    expect(parsed?.reference).toBe("305938344343")
  })
})
