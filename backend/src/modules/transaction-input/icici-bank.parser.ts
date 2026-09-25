import {
  extractAccountLast4,
  extractAmount,
  extractDate,
  extractPayee,
  extractReference,
} from "./bank-sms.fields.js"
import type { BankSmsParser } from "./bank-sms.types.js"
import type { ParsedBankTransaction } from "./transaction-input.types.js"

const ACCOUNT = /\b(?:a\/c|acct|account)\b/i

export function isNonTransactionalIciciSms(text: string): boolean {
  return /\bicici\b/i.test(text) && /\bcredit\s+card\b/i.test(text)
}

export const iciciBankSmsParser: BankSmsParser = {
  name: "icici-bank",
  parse(text: string): ParsedBankTransaction | null {
    const compact = text.replace(/\s+/g, " ").trim()

    if (isNonTransactionalIciciSms(compact) || !isIciciAccountSms(compact)) {
      return null
    }

    const type = accountDirection(compact)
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
      accountLast4: extractAccountLast4(compact),
      rawInput: text,
    }
  },
}

function isIciciAccountSms(text: string): boolean {
  if (!ACCOUNT.test(text)) {
    return false
  }

  return /\bicici\b/i.test(text) || /\bdear customer\b/i.test(text)
}

function accountDirection(text: string): ParsedBankTransaction["type"] | null {
  if (/\b(?:a\/c|acct|account)\b[^.;]{0,80}\bdebited\b/i.test(text)) {
    return "EXPENSE"
  }

  if (/\b(?:a\/c|acct|account)\b[^.;]{0,80}\bcredited\b/i.test(text)) {
    return "INCOME"
  }

  return null
}

function extractMerchant(text: string, type: ParsedBankTransaction["type"]): string | null {
  const counterparty = text.match(/;\s*([A-Za-z][A-Za-z0-9 ]*?)\s+credited\b/i)

  if (counterparty?.[1]) {
    return counterparty[1].trim()
  }

  if (type === "INCOME") {
    return extractSender(text) ?? extractPayee(text)
  }

  return extractPayee(text)
}

function extractSender(text: string): string | null {
  const match = text.match(/\bfrom\s+([A-Za-z][A-Za-z0-9]*)/i)

  if (!match?.[1] || /^(?:your|the|a|upi)$/i.test(match[1])) {
    return null
  }

  return match[1]
}
