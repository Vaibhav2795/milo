import { describe, expect, it } from "vitest"

import {
  isBankTransactionMessage,
  parseBankTransaction,
} from "../src/modules/transaction-input/bank-sms.parser.js"

const hdfcSms = `Sent Rs.500.00
From HDFC Bank A/C *1111
To Blinkit
On 19/09/26
Ref 129873929712
Not You?
Call 18002586161/SMS BLOCK UPI to 7308080808`

function sms(lines: string[]) {
  return lines.join("\n")
}

describe("bank SMS parser", () => {
  it("parses the HDFC-style example", () => {
    const parsed = parseBankTransaction(hdfcSms)

    expect(parsed).toMatchObject({
      type: "EXPENSE",
      amount: "500.00",
      currency: "INR",
      merchant: "Blinkit",
      reference: "129873929712",
      accountLast4: "1111",
    })
    expect(parsed?.transactionDate?.toISOString()).toBe("2026-09-19T00:00:00.000Z")
  })

  it("parses Sent Rs.500", () => {
    expect(
      parseBankTransaction(
        sms(["Sent Rs.500", "From HDFC Bank A/C *1111", "To Blinkit", "Ref 1"]),
      )?.amount,
    ).toBe("500")
  })

  it("parses Sent Rs.500.00", () => {
    expect(
      parseBankTransaction(
        sms(["Sent Rs.500.00", "From HDFC Bank A/C *1111", "To Blinkit", "Ref 1"]),
      )?.amount,
    ).toBe("500.00")
  })

  it("parses an INR amount", () => {
    expect(
      parseBankTransaction(
        sms(["Sent INR 500.00", "From HDFC Bank A/C *1111", "To Blinkit", "Ref 1"]),
      )?.amount,
    ).toBe("500.00")
  })

  it("treats Debited as an expense", () => {
    expect(
      parseBankTransaction(
        sms(["Debited Rs 250", "A/C XX1111", "To Swiggy", "Ref 9"]),
      )?.type,
    ).toBe("EXPENSE")
  })

  it("treats Paid as an expense", () => {
    expect(
      parseBankTransaction(
        sms(["Paid Rs 80", "Account *1111", "To Uber", "Ref 9"]),
      )?.type,
    ).toBe("EXPENSE")
  })

  it("treats Received as income", () => {
    expect(
      parseBankTransaction(
        sms(["Received Rs.1000.00", "From Rahul", "To HDFC Bank A/C *1111", "Ref 9"]),
      )?.type,
    ).toBe("INCOME")
  })

  it("treats Credited as income", () => {
    expect(
      parseBankTransaction(
        sms(["Credited INR 2100", "From Salary", "Account *2222", "Ref 9"]),
      )?.type,
    ).toBe("INCOME")
  })

  it("extracts the merchant without the To label", () => {
    expect(parseBankTransaction(hdfcSms)?.merchant).toBe("Blinkit")
  })

  it("parses DD/MM/YY", () => {
    expect(parseBankTransaction(hdfcSms)?.transactionDate?.toISOString()).toBe(
      "2026-09-19T00:00:00.000Z",
    )
  })

  it("parses DD/MM/YYYY", () => {
    const parsed = parseBankTransaction(
      sms([
        "Sent Rs.500.00",
        "From HDFC Bank A/C *1111",
        "To Blinkit",
        "On 19/09/2026",
        "Ref 1",
      ]),
    )

    expect(parsed?.transactionDate?.toISOString()).toBe("2026-09-19T00:00:00.000Z")
  })

  it("extracts a Ref value", () => {
    expect(parseBankTransaction(hdfcSms)?.reference).toBe("129873929712")
  })

  it("extracts a UPI Ref value", () => {
    const parsed = parseBankTransaction(
      sms([
        "Sent Rs.500",
        "From HDFC Bank A/C *1111",
        "To Blinkit",
        "UPI Ref No: 99887766",
      ]),
    )

    expect(parsed?.reference).toBe("99887766")
  })

  it("extracts the account last four digits", () => {
    expect(parseBankTransaction(hdfcSms)?.accountLast4).toBe("1111")
    expect(
      parseBankTransaction(
        sms(["Sent Rs.10", "A/C XX4321", "To Blinkit", "Ref 1"]),
      )?.accountLast4,
    ).toBe("4321")
  })

  it("ignores the security footer", () => {
    const parsed = parseBankTransaction(hdfcSms)

    expect(parsed?.merchant).toBe("Blinkit")
    expect(parsed?.merchant).not.toMatch(/Not You|BLOCK|Call/i)
  })

  it("returns null when the reference is missing", () => {
    expect(
      parseBankTransaction(
        sms(["Sent Rs.500.00", "From HDFC Bank A/C *1111", "To Blinkit", "On 19/09/26"]),
      ),
    ).toBeNull()
  })

  it("returns null when the account is missing", () => {
    expect(
      parseBankTransaction(sms(["Sent Rs.500.00", "To Blinkit", "Ref 129873929712"])),
    ).toBeNull()
  })

  it("returns null when the merchant is missing", () => {
    expect(
      parseBankTransaction(
        sms(["Sent Rs.500.00", "From HDFC Bank A/C *1111", "Ref 129873929712"]),
      ),
    ).toBeNull()
  })

  it("returns null for an invalid amount", () => {
    expect(
      parseBankTransaction(
        sms(["Sent Rs.abc", "From HDFC Bank A/C *1111", "To Blinkit", "Ref 1"]),
      ),
    ).toBeNull()
  })

  it("returns null for a zero amount", () => {
    expect(
      parseBankTransaction(
        sms(["Sent Rs.0.00", "From HDFC Bank A/C *1111", "To Blinkit", "Ref 1"]),
      ),
    ).toBeNull()
  })

  it("does not detect an ordinary expense message", () => {
    expect(isBankTransactionMessage("spent 500 on Blinkit")).toBe(false)
    expect(parseBankTransaction("spent 500 on Blinkit")).toBeNull()
  })

  it("does not detect ordinary Telegram text", () => {
    expect(isBankTransactionMessage("How much did I spend?")).toBe(false)
    expect(isBankTransactionMessage("/expense 450 Swiggy")).toBe(false)
  })

  it("preserves the original raw input", () => {
    expect(parseBankTransaction(hdfcSms)?.rawInput).toBe(hdfcSms)
  })

  it("never returns a full account number", () => {
    const fullAccount = "123456789012"
    const parsed = parseBankTransaction(
      sms([`Sent Rs.20`, `Account ${fullAccount}`, "To Blinkit", "Ref 44"]),
    )

    expect(parsed?.accountLast4).toBe("9012")
    expect(parsed?.merchant).not.toContain(fullAccount)
    expect(parsed?.reference).not.toContain(fullAccount)
    expect(JSON.stringify({ ...parsed, rawInput: undefined })).not.toContain(fullAccount)
  })

  it("accepts extra whitespace and blank lines", () => {
    const parsed = parseBankTransaction(
      [
        "  Sent    Rs.   500.00  ",
        "",
        "From   HDFC Bank   A/C   *1111",
        "To    Blinkit   ",
        "",
        "On   19/09/26",
        "Ref    129873929712",
      ].join("\n"),
    )

    expect(parsed).toMatchObject({
      amount: "500.00",
      merchant: "Blinkit",
      reference: "129873929712",
      accountLast4: "1111",
    })
    expect(parsed?.transactionDate?.toISOString()).toBe("2026-09-19T00:00:00.000Z")
  })
})
