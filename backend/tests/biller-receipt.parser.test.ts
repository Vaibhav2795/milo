import { describe, expect, it } from "vitest"
import { parseBankSms } from "../src/modules/transaction-input/bank-sms.registry.js"

describe("a biller's payment receipt", () => {
  it("reads Airtel's 'we've received Rs. 1179 against your Wi-Fi' as an expense at Airtel", () => {
    const parsed = parseBankSms(
      "Hi, we've received Rs. 1179 against your Airtel Wi-Fi 032618685429_wifi . Your services will resume within 1 hour. To download payment receipt or know more about your connection, visit Airtel Thanks App www.airtel.in/airtel.in/5/trnxsbb",
    )
    expect(parsed).toMatchObject({ type: "EXPENSE", amount: "1179", merchant: "Airtel" })
  })

  it("reads other receipt wordings as expenses too", () => {
    expect(parseBankSms("Thank you for your payment of Rs 499.00 towards your Jio number 98XXXXXX12.")).toMatchObject({ type: "EXPENSE", amount: "499.00" })
    expect(parseBankSms("Recharge of Rs 299 is successful for your number 98XXXXXX12. Validity 28 days.")).toMatchObject({ type: "EXPENSE", amount: "299" })
    expect(parseBankSms("Dear customer, payment of Rs 1,250 has been received against your BESCOM bill. Thank you.")).toMatchObject({
      type: "EXPENSE",
      amount: "1250",
    })
  })

  it("leaves money arriving in your bank as income", () => {
    const credit = parseBankSms("Rs 5000 has been received in your a/c XX1234 from RAHUL via UPI Ref 123456789012.")
    expect(credit?.type).not.toBe("EXPENSE")
    const salary = parseBankSms("INR 1,20,000 credited to your A/c XX1234 on 07-12-26. Info: SALARY.")
    expect(salary?.type).toBe("INCOME")
  })
})
