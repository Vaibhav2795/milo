import { describe, expect, it } from "vitest"
import { parseBankSms, parseBankSmsBatch } from "../src/modules/transaction-input/bank-sms.registry.js"

const read = (text: string) => {
  const parsed = parseBankSms(text)
  return parsed && { type: parsed.type, amount: parsed.amount, merchant: parsed.merchant, reference: parsed.reference }
}

describe("pasted bank and UPI messages", () => {
  it.each([
    [
      "Sent Rs.450.00 From HDFC Bank A/C x1234 To SWIGGY On 06/12/26 Ref 634512345678 Not You? Call 18002586161/SMS BLOCK UPI to 7308080808",
      { type: "EXPENSE", amount: "450.00", merchant: "SWIGGY", reference: "634512345678" },
    ],
    [
      "Dear UPI user A/C X1234 debited by 450.0 on date 06Dec26 trf to SWIGGY Refno 634512345678. If not u? call 1800111109. -SBI",
      { type: "EXPENSE", amount: "450.0", merchant: "SWIGGY", reference: "634512345678" },
    ],
    [
      "INR 450.00 debited from A/c no. XX1234 on 06-12-26 at 10:20:11 IST. Info- UPI/P2M/634512345678/SWIGGY. Not you? SMS BLOCKALL 1234 to 919951860002 - Axis Bank",
      { type: "EXPENSE", amount: "450.00", merchant: "SWIGGY" },
    ],
    [
      "Rs 50,000.00 credited to a/c XX1234 on 01-12-26 by NEFT from ACME PVT LTD. Avl Bal Rs 1,20,000.00 - Kotak Bank",
      { type: "INCOME", amount: "50000.00", merchant: "ACME" },
    ],
    ["Paid Rs. 120 to Chai Point via PhonePe. UPI Ref: 634512345679", { type: "EXPENSE", amount: "120", merchant: "Chai Point", reference: "634512345679" }],
    ["Received Rs 500 from rahul.sharma@okaxis via UPI. Ref 634512345680", { type: "INCOME", amount: "500", merchant: "rahul" }],
  ])("reads %s", (text, expected) => {
    expect(read(text)).toMatchObject(expected)
  })

  it("leaves typed messages and questions to the chat", () => {
    for (const text of ["sent 5000 to mom", "450 swiggy", "paid 450 for swiggy using upi", "did rs 450 get debited from my a/c?", "₹450 paid to Swiggy"]) {
      expect(read(text)).toBeNull()
    }
  })

  it("reads several messages pasted together, one card each", () => {
    const batch = parseBankSmsBatch(
      [
        "Sent Rs.450.00 From HDFC Bank A/C x1234 To SWIGGY On 06/12/26 Ref 634512345678",
        "",
        "Paid Rs. 120 to Chai Point via PhonePe. UPI Ref: 634512345679",
        "",
        "Your OTP is 123456",
      ].join("\n"),
    )
    expect(batch?.parsed.map((item) => item.merchant)).toEqual(["SWIGGY", "Chai Point"])
    expect(batch?.skipped).toBe(1)
    // One SMS over several lines stays one message.
    expect(parseBankSmsBatch("Sent Rs.450.00\nFrom HDFC Bank A/C *1234\nTo SWIGGY\nOn 06/12/26\nRef 634512345678")).toBeNull()
  })
})
