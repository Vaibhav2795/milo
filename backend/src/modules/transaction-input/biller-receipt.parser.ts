import type { BankSmsParser } from "./bank-sms.types.js"
import { BRANDS } from "./merchant-brands.js"
import type { ParsedBankTransaction } from "./transaction-input.types.js"

/**
 * A company confirming a payment you made to it: "we've received Rs. 1179
 * against your Airtel Wi-Fi", "Thank you for your payment of Rs 499",
 * "Recharge of Rs 299 is successful". "Received" here is the biller speaking,
 * so the money went out: an expense, never income.
 */
const AMOUNT = String.raw`(?:rs\.?|inr|₹)\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?`

const RECEIPTS = [
  // "we've received Rs. 1179 against your Airtel Wi-Fi", "we have received payment of Rs 500 towards your bill"
  new RegExp(String.raw`\bwe(?:'|’)?ve\s+received|\bwe\s+have\s+received`, "i"),
  // "Rs 799 has been received against/towards your bill"
  new RegExp(String.raw`\bhas\s+been\s+received\s+(?:against|towards|for)\s+(?:your|ur|the)\b`, "i"),
  // "payment of Rs 499 received/successful"
  new RegExp(String.raw`\bpayment\s+of\s+${AMOUNT}\s+(?:has\s+been\s+|is\s+|was\s+)?(?:received|successful|successfully)`, "i"),
  // "Thank you for your payment of Rs 499"
  new RegExp(String.raw`\bthank(?:s|\s+you)\s+for\s+(?:your\s+|the\s+)?payment\s+of\s+${AMOUNT}`, "i"),
  // "Recharge of Rs 299 is successful"
  new RegExp(String.raw`\brecharge\s+of\s+${AMOUNT}\s+(?:is|was|has\s+been)\s+(?:successful|done|completed)`, "i"),
]

/** It must be about the person's own account, bill or service. */
const YOURS = /\b(?:against|towards|for|on)\s+(?:your|ur|the)\b|\byour\s+(?:bill|account|a\/c|connection|plan|number|services?)\b|\bthank(?:s|\s+you)\s+for\b|\brecharge\s+of\b/i

/** A bank telling you money arrived is income: leave those to the bank parsers. */
const BANK_CREDIT =
  /\bcredited\b|\breceived\s+(?:in|into|to)\s+(?:your\s+)?(?:a\/c|account|bank|wallet)\b|\breceived\s+from\b|\bfrom\s+\S+@\S+/i

export const billerReceiptParser: BankSmsParser = {
  name: "biller-receipt",
  parse(text: string): ParsedBankTransaction | null {
    const compact = text.replace(/\s+/g, " ").trim()
    if (BANK_CREDIT.test(compact)) return null
    if (!RECEIPTS.some((pattern) => pattern.test(compact)) || !YOURS.test(compact)) return null

    const amount = new RegExp(AMOUNT, "i").exec(compact)
    if (!amount) return null
    const value = `${amount[1]!.replace(/,/g, "")}${amount[2] ? `.${amount[2]}` : ""}`
    if (!(Number(value) > 0)) return null

    return {
      type: "EXPENSE",
      amount: value,
      currency: "INR",
      merchant: brandIn(compact),
      transactionDate: null,
      reference: null,
      accountLast4: null,
      rawInput: text,
    }
  },
}

/** The company the receipt is from, by the brand names Milo knows. */
function brandIn(text: string): string | null {
  const lower = text.toLowerCase()
  for (const brand of BRANDS) {
    if (brand.keys.some((key) => new RegExp(`\\b${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(lower))) return brand.name
  }
  return null
}
