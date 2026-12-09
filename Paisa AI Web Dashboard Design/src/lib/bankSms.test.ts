import { describe, expect, it } from "vitest"
import { countBankSms } from "./bankSms"

const HDFC = "Sent Rs.450.00 From HDFC Bank A/C x1234 To SWIGGY On 06/12/26 Ref 634512345001 Not You? Call 18002586161"
const SBI = "Dear UPI user A/C X1234 debited by 1240.0 on date 05Dec26 trf to BIGBAZAAR Refno 634911223344. If not u? call 1800111109. -SBI"
const PHONEPE = "Paid Rs. 120 to Chai Point via PhonePe. UPI Ref: 634512345002"

describe("countBankSms", () => {
  it("spots bank and UPI SMS, one or several", () => {
    expect(countBankSms(HDFC)).toBe(1)
    expect(countBankSms(SBI)).toBe(1)
    expect(countBankSms(PHONEPE)).toBe(1)
    expect(countBankSms([HDFC, SBI, PHONEPE].join("\n\n"))).toBe(3)
    expect(countBankSms([HDFC, PHONEPE].join("\n"))).toBe(2)
  })

  it("leaves typed messages and questions alone", () => {
    expect(countBankSms("450 swiggy")).toBe(0)
    expect(countBankSms("sent 5000 to mom for rent this month")).toBe(0)
    expect(countBankSms("why was Rs 500 debited from my account via UPI?")).toBe(0)
  })
})
