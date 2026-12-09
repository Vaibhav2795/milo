import { axisBankSmsParser } from "./axis-bank.parser.js"
import { billerReceiptParser } from "./biller-receipt.parser.js"
import { commonSmsParser, readMerchant } from "./common-sms.parser.js"
import { hdfcBankSmsParser } from "./bank-sms.parser.js"
import type { BankSmsParser } from "./bank-sms.types.js"
import { genericUpiParser } from "./generic-upi.parser.js"
import { iciciBankSmsParser } from "./icici-bank.parser.js"
import { sbiBankSmsParser } from "./sbi-bank.parser.js"
import type { ParsedBankTransaction } from "./transaction-input.types.js"

export const bankSmsParsers: BankSmsParser[] = [
  // First: a biller's "we've received Rs X against your …" is a payment you made, not income.
  billerReceiptParser,
  hdfcBankSmsParser,
  iciciBankSmsParser,
  sbiBankSmsParser,
  axisBankSmsParser,
  genericUpiParser,
  // Last: the shapes the ones above miss (HDFC "Sent Rs…", SBI "debited by…", UPI apps).
  commonSmsParser,
]

/** Questions about money ("did ₹450 get debited from my a/c?") are for the chat, not records. */
const QUESTION = /^\s*(?:did|does|do|how|what|when|why|which|where|is|was|were|can|could|kya|kitna|kitne|kab|kaise|kyun)\b/i

export function parseBankSms(text: string): ParsedBankTransaction | null {
  if (QUESTION.test(text)) return null

  for (const parser of bankSmsParsers) {
    const parsed = parser.parse(text)

    if (parsed) {
      // A bank's parser can find the amount but miss who it was (Axis "UPI/P2M/…/SWIGGY").
      return parsed.merchant ? parsed : { ...parsed, merchant: readMerchant(text.replace(/\s+/g, " "), parsed.type) }
    }
  }

  return null
}

/**
 * Several messages pasted at once: blocks split by blank lines, or one per
 * line. Null unless at least two of them read as bank messages, so a single
 * SMS that spans lines is still read whole.
 */
export function parseBankSmsBatch(text: string): { parsed: ParsedBankTransaction[]; skipped: number } | null {
  const normalized = text.replace(/\r\n/g, "\n").trim()
  for (const separator of [/\n\s*\n/, /\n/]) {
    const pieces = normalized.split(separator).map((piece) => piece.trim()).filter(Boolean)
    if (pieces.length < 2) continue
    const parsed = pieces.map((piece) => parseBankSms(piece))
    const found = parsed.filter((item): item is ParsedBankTransaction => item !== null)
    if (found.length >= 2) return { parsed: found, skipped: pieces.length - found.length }
  }
  return null
}
