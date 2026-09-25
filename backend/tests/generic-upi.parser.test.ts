import { describe, expect, it } from "vitest"

import { genericUpiParser } from "../src/modules/transaction-input/generic-upi.parser.js"

const parse = (text: string) => genericUpiParser.parse(text)

describe("generic UPI parser", () => {
  it("parses a UPI debit with a merchant", () => {
    const parsed = parse(
      "Your account has been debited by Rs.500 for UPI transaction to Blinkit",
    )

    expect(parsed).toMatchObject({
      type: "EXPENSE",
      amount: "500",
      merchant: "Blinkit",
      currency: "INR",
    })
  })

  it("parses a UPI debit with a reference", () => {
    const parsed = parse(
      "Rs 500.00 debited from your account via UPI to Blinkit. UPI Ref No 614657600111",
    )

    expect(parsed?.reference).toBe("614657600111")
    expect(parsed?.amount).toBe("500.00")
  })

  it("parses a UPI debit with a date", () => {
    const parsed = parse(
      "UPI payment of Rs.500 to Swiggy on 19-09-2026. Txn ID 123456789012",
    )

    expect(parsed?.merchant).toBe("Swiggy")
    expect(parsed?.transactionDate?.toISOString()).toBe("2026-09-19T00:00:00.000Z")
  })

  it("parses a UPI credit as income", () => {
    const credited = parse("Rs.10,000 credited to your account via UPI from Rahul")
    const received = parse("UPI credit of Rs.10000 received from Rahul")

    expect(credited).toMatchObject({ type: "INCOME", amount: "10000", merchant: "Rahul" })
    expect(received).toMatchObject({ type: "INCOME", amount: "10000", merchant: "Rahul" })
  })

  it.each([
    ["Ref 614657600111", "614657600111"],
    ["Reference: ABC12345678", "ABC12345678"],
    ["UTR 998877665544", "998877665544"],
    ["UPI Transaction ID 112233445566", "112233445566"],
  ])("reads reference label %s", (label, reference) => {
    const parsed = parse(`Paid Rs.500 to Uber via UPI. ${label}`)

    expect(parsed?.reference).toBe(reference)
    expect(parsed?.merchant).toBe("Uber")
  })

  it("allows a missing merchant", () => {
    const parsed = parse("Your account has been debited by Rs.500 via UPI")

    expect(parsed).toMatchObject({ type: "EXPENSE", amount: "500", merchant: null })
  })

  it("allows a missing reference", () => {
    const parsed = parse("Paid Rs.500 to Blinkit via UPI")

    expect(parsed).toMatchObject({ merchant: "Blinkit", reference: null })
  })

  it("leaves the date empty when the SMS has none", () => {
    expect(parse("Rs.500 sent to Blinkit")?.transactionDate).toBeNull()
  })

  it.each([
    "spent 500 on Blinkit",
    "spent ₹500 on Blinkit",
    "I paid 500 to Blinkit",
    "pay 500 to Blinkit",
    "send 500 to Rahul",
    "show my transactions",
    "₹500 Blinkit",
    "add 500 food",
  ])("does not parse %s", (text) => {
    expect(parse(text)).toBeNull()
  })
})
