import type { BankSmsParser } from "./bank-sms.types.js"
import type { ParsedBankTransaction } from "./transaction-input.types.js"

const AMOUNT = /(?:rs\.?|inr|₹)\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?/i
const DATE = /(?:\bon\b|date\s*:)\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})/i
const REFERENCE =
  /(?:upi\s+transaction\s+id|upi\s+ref(?:\s+no)?|transaction\s+id|txn\s+id|utr|ref(?:erence)?(?:\s+no)?)\s*:?\s*([A-Za-z0-9]{8,})/i
const ACCOUNT = /(?:a\/c|account)\s+(?:(?:\*|x)+)?(\d{4,})/i

export const genericUpiParser: BankSmsParser = {
  name: "generic-upi",
  parse(text: string): ParsedBankTransaction | null {
    const compact = text.replace(/\s+/g, " ").trim()

    if (!isUpiSms(compact)) {
      return null
    }

    const type = transactionType(compact)
    const amount = extractAmount(compact)

    if (!type || !amount) {
      return null
    }

    return {
      type,
      amount,
      currency: "INR",
      merchant: extractMerchant(compact, type),
      transactionDate: extractDate(compact),
      reference: extractReference(compact),
      accountLast4: extractAccount(compact),
      rawInput: text,
    }
  },
}

function isUpiSms(text: string): boolean {
  if (/^(?:spent|spend|i paid|pay|add|show|how much|send)\b/i.test(text)) {
    return false
  }

  if (!AMOUNT.test(text)) {
    return false
  }

  return (
    /\b(?:debited|credited)\b/i.test(text) ||
    /\bupi\b/i.test(text) ||
    /\b(?:utr|txn\s+id|transaction\s+id|upi\s+ref)\b/i.test(text) ||
    /\brs\.?\s*[\d,.]+\s+sent to\b/i.test(text)
  )
}

function transactionType(text: string): ParsedBankTransaction["type"] | null {
  if (/\b(?:credited|upi credit|received)\b/i.test(text)) {
    return "INCOME"
  }

  if (
    /\bdebited\b/i.test(text) ||
    /\bupi payment\b/i.test(text) ||
    /\bupi transaction\b/i.test(text) ||
    /\bvia upi\b/i.test(text) ||
    /\brs\.?\s*[\d,.]+\s+sent to\b/i.test(text)
  ) {
    return "EXPENSE"
  }

  return null
}

function extractAmount(text: string): string | null {
  const match = text.match(AMOUNT)

  if (!match?.[1]) {
    return null
  }

  const whole = match[1].replace(/,/g, "").replace(/^0+(?=\d)/, "")
  const fraction = match[2]

  if (!/[1-9]/.test(`${whole}${fraction ?? ""}`)) {
    return null
  }

  return fraction === undefined ? whole : `${whole}.${fraction}`
}

function extractMerchant(
  text: string,
  type: ParsedBankTransaction["type"],
): string | null {
  const labeled = text.match(/\bmerchant\s*:\s*([A-Za-z][A-Za-z0-9]*)/i)

  if (labeled?.[1]) {
    return cleanName(labeled[1])
  }

  const payee = text.match(/\b(?:paid\s+)?to\s+([A-Za-z][A-Za-z0-9]*)/i)

  if (payee?.[1] && !/^(?:your|the|a)$/i.test(payee[1])) {
    return cleanName(payee[1])
  }

  if (type === "INCOME") {
    const sender = text.match(/\bfrom\s+([A-Za-z][A-Za-z0-9]*)/i)

    if (sender?.[1] && !/^(?:your|the|a)$/i.test(sender[1])) {
      return cleanName(sender[1])
    }
  }

  return null
}

function extractDate(text: string): Date | null {
  const match = text.match(DATE)

  if (!match) {
    return null
  }

  const day = Number(match[1])
  const month = Number(match[2])
  const yearToken = match[3] ?? ""
  const year = yearToken.length === 2 ? 2000 + Number(yearToken) : Number(yearToken)
  const date = new Date(Date.UTC(year, month - 1, day))

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }

  return date
}

function extractReference(text: string): string | null {
  return text.match(REFERENCE)?.[1] ?? null
}

function extractAccount(text: string): string | null {
  const digits = text.match(ACCOUNT)?.[1]

  return digits ? digits.slice(-4) : null
}

function cleanName(value: string): string {
  return value.replace(/[.,;:]+$/g, "").trim()
}
