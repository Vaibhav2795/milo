import { extractAccountLast4, extractDate, extractReference } from "./bank-sms.fields.js"
import type { BankSmsParser } from "./bank-sms.types.js"
import type { ParsedBankTransaction } from "./transaction-input.types.js"

/**
 * The shapes the bank-specific parsers miss, as people paste them from their
 * SMS app or a UPI app's notification:
 *
 *   Sent Rs.450.00 From HDFC Bank A/C x1234 To SWIGGY On 06/12/26 Ref 6345…
 *   A/C X1234 debited by 450.0 on date 06Dec26 trf to SWIGGY Refno 6345… -SBI
 *   Paid Rs. 120 to Chai Point via PhonePe. UPI Ref: 6345…
 *   Rs 50,000.00 credited to a/c XX1234 by NEFT from ACME PVT LTD
 *
 * It only reads text that looks like it came from a bank or UPI app: an amount
 * in rupees and a bank word (a/c, UPI, ref, debited…). "sent 5000 to mom",
 * typed by hand, is left to the chat.
 */

const RUPEES = /(?:rs\.?|inr|₹)\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?/i
/** SBI writes "debited by 450.0", with no currency. */
const DEBITED_BY = /\b(?:debited|credited)\s+(?:by|for|with)\s+(?:rs\.?|inr|₹)?\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?/i
const BANK_WORDS =
  /\b(?:a\/c|acct|account|upi|utr|ref(?:no)?|refno|imps|neft|rtgs|debited|credited|avl\.? bal|bank|gpay|google pay|phonepe|paytm|bhim|vpa)\b/i

const OUT = /\b(?:sent|paid|debited|withdrawn|spent|transferred|payment of|purchase)\b/i
const IN = /\b(?:credited|received|deposited|refund(?:ed)?)\b/i

export const commonSmsParser: BankSmsParser = {
  name: "common-sms",
  parse(text: string): ParsedBankTransaction | null {
    const compact = text.replace(/\s+/g, " ").trim()
    if (!BANK_WORDS.test(compact)) return null

    const amount = readAmount(compact)
    if (!amount) return null

    const type = readType(compact)
    if (!type) return null

    return {
      type,
      amount,
      currency: "INR",
      merchant: readMerchant(compact, type),
      transactionDate: extractDate(compact) ?? compactDate(compact),
      reference: extractReference(compact) ?? refno(compact),
      accountLast4: extractAccountLast4(compact),
      rawInput: text,
    }
  },
}

function readAmount(text: string): string | null {
  const match = text.match(RUPEES) ?? text.match(DEBITED_BY)
  if (!match?.[1]) return null
  const whole = match[1].replace(/,/g, "").replace(/^0+(?=\d)/, "")
  const fraction = match[2]
  if (!/[1-9]/.test(`${whole}${fraction ?? ""}`)) return null
  return fraction === undefined ? whole : `${whole}.${fraction}`
}

/** Whichever word comes first decides: "credited … debited from" is still money in. */
function readType(text: string): ParsedBankTransaction["type"] | null {
  const out = text.search(OUT)
  const into = text.search(IN)
  if (out === -1 && into === -1) return null
  if (into === -1) return "EXPENSE"
  if (out === -1) return "INCOME"
  return into < out ? "INCOME" : "EXPENSE"
}

/** Where a name stops: the next field of the SMS. */
const STOP = String.raw`(?=\s+(?:on|ref|refno|upi|via|using|from|at|avl|info|not you|if not|txn|utr|dated|date|\(|-)\b|[.,;(]|\s*$)`
const NAME = String.raw`([A-Za-z][A-Za-z0-9&'@._ -]{1,60}?)`

const OUT_NAMES = [
  // Axis and others: "Info- UPI/P2M/634512345678/SWIGGY"
  new RegExp(String.raw`\bupi\/p2[ma]\/\d+\/${NAME}(?=\/|\s|$|\.)`, "i"),
  // SBI: "trf to SWIGGY Refno …"
  new RegExp(String.raw`\b(?:trf|transfer(?:red)?)\s+to\s+(?:vpa\s+)?${NAME}${STOP}`, "i"),
  // "To SWIGGY On 06/12/26", "paid to Chai Point via PhonePe", "to VPA swiggy@icici"
  new RegExp(String.raw`\b(?:paid\s+)?to\s+(?:vpa\s+|merchant\s+)?${NAME}${STOP}`, "i"),
  new RegExp(String.raw`\bat\s+${NAME}${STOP}`, "i"),
]

const IN_NAMES = [
  new RegExp(String.raw`\bupi\/p2[ma]\/\d+\/${NAME}(?=\/|\s|$|\.)`, "i"),
  // "by NEFT from ACME PVT LTD", "from VPA rahul@okaxis", "by UPI from Rahul"
  new RegExp(String.raw`\bfrom\s+(?:vpa\s+)?${NAME}${STOP}`, "i"),
  new RegExp(String.raw`\bby\s+(?!neft|imps|rtgs|upi|transfer|a\/c)${NAME}${STOP}`, "i"),
]

/** Words that follow "to"/"from" in an SMS but aren't anyone's name. */
const NOT_A_NAME = /^(?:your|the|a|an|you|a\/c|ac|acct|account|bank|upi|beneficiary|card|wallet|mobile|dispute|block|report|hdfc bank|sbi|icici bank|axis bank)\b/i

export function readMerchant(text: string, type: ParsedBankTransaction["type"]): string | null {
  for (const pattern of type === "INCOME" ? IN_NAMES : OUT_NAMES) {
    const name = clean(text.match(pattern)?.[1])
    if (name) return name
  }
  return null
}

function clean(raw: string | undefined): string | null {
  if (!raw) return null
  // A VPA reads better as its handle: "swiggy@icici" → "swiggy".
  let name = raw.includes("@") ? raw.split("@")[0]! : raw
  name = name
    .replace(/[._-]+/g, " ")
    .replace(/\b(?:pvt|private)?\s*(?:ltd|limited)\b\.?/gi, "")
    .replace(/\s+/g, " ")
    .trim()
  if (name.length < 2 || NOT_A_NAME.test(name) || /^\d+$/.test(name) || /^x+\d+$/i.test(name)) return null
  return name
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]

/** "06Dec26", as SBI writes it. */
function compactDate(text: string): Date | null {
  const match = text.match(/\b(\d{1,2})(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(\d{2}|\d{4})\b/i)
  if (!match) return null
  const day = Number(match[1])
  const month = MONTHS.indexOf(match[2]!.toLowerCase())
  const year = match[3]!.length === 2 ? 2000 + Number(match[3]) : Number(match[3])
  const date = new Date(Date.UTC(year, month, day))
  return date.getUTCDate() === day && date.getUTCMonth() === month ? date : null
}

/** "Refno 634512345678" (SBI), which the shared reference pattern doesn't cover. */
function refno(text: string): string | null {
  return text.match(/\brefno\.?\s*:?\s*([A-Za-z0-9]{8,})/i)?.[1] ?? null
}
