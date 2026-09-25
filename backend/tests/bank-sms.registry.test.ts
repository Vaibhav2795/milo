import { describe, expect, it } from "vitest"

import { parseBankTransaction } from "../src/modules/transaction-input/bank-sms.parser.js"
import { parseBankSms } from "../src/modules/transaction-input/bank-sms.registry.js"

const hdfcSms = `Sent Rs.500.00
From HDFC Bank A/C *1111
To Blinkit
On 19/09/26
Ref 129873929712`

describe("bank SMS registry", () => {
  it("keeps the HDFC parser first", () => {
    const parsed = parseBankSms(hdfcSms)

    expect(parsed).toEqual(parseBankTransaction(hdfcSms))
    expect(parsed).toMatchObject({
      type: "EXPENSE",
      amount: "500.00",
      merchant: "Blinkit",
      reference: "129873929712",
      accountLast4: "1111",
    })
    expect(parsed?.transactionDate?.toISOString()).toBe("2026-09-19T00:00:00.000Z")
  })

  it("parses a generic UPI SMS the HDFC parser does not handle", () => {
    const text = "UPI payment of Rs.500 to Blinkit. UPI Ref No 614657600111"

    expect(parseBankTransaction(text)).toBeNull()
    expect(parseBankSms(text)).toMatchObject({
      type: "EXPENSE",
      amount: "500",
      merchant: "Blinkit",
      reference: "614657600111",
    })
  })

  it("parses an ICICI SMS before the generic parser", () => {
    const text =
      "Dear Customer, your A/c XX1234 has been debited by Rs.500.00 on 19-09-2026 for UPI transaction to Blinkit."

    expect(parseBankSms(text)).toMatchObject({
      type: "EXPENSE",
      merchant: "Blinkit",
      accountLast4: "1234",
    })
  })

  it("parses an SBI SMS", () => {
    expect(
      parseBankSms("Dear UPI User, A/C XX1234 debited by Rs 500.00 on 19-09-26 to Blinkit."),
    ).toMatchObject({ type: "EXPENSE", merchant: "Blinkit", accountLast4: "1234" })
  })

  it("parses an Axis SMS", () => {
    expect(
      parseBankSms("Acct XX1234 debited with INR 500.00 for UPI transaction to Blinkit."),
    ).toMatchObject({ type: "EXPENSE", merchant: "Blinkit", accountLast4: "1234" })
  })

  it("returns null for an unknown message without calling AI", () => {
    expect(parseBankSms("how much did I spend on Blinkit?")).toBeNull()
    expect(parseBankSms("spent 500 on Blinkit")).toBeNull()
    expect(parseBankSms("send 500 to Rahul")).toBeNull()
    expect(parseBankSms("Blinkit 500")).toBeNull()
  })
})
