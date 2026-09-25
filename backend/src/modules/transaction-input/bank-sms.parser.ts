import type { BankSmsParser } from "./bank-sms.types.js"
import type { ParsedBankTransaction } from "./transaction-input.types.js"

const DIRECTION =
  /^(sent|debited|paid|received|credited|transferred)\s+(?:rs\.?|inr)\s*(\d+(?:\.\d{1,2})?)\b/i

const SECURITY =
  /^(not you\??|call\b|sms block\b|block upi\b|customer care\b|contact\b)/i

const ACCOUNT = /(?:a\/c|account)\s+(?:(?:\*|x)+)?(\d{4,})/i

const REFERENCE =
  /^(?:upi\s+ref(?:\s+no)?|transaction\s+id|txn\s+id|reference|ref)\s*:?\s*([A-Za-z0-9]+)\s*$/i

const ON_DATE = /^on\s+(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/i

export function isBankTransactionMessage(input: string): boolean {
  return parseBankTransaction(input) !== null
}

export function parseBankTransaction(input: string): ParsedBankTransaction | null {
  const parsedLines = input
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim().replace(/\s+/g, " "))
    .filter((line) => line.length > 0 && !SECURITY.test(line))

  const amountLine = parsedLines
    .map((line) => line.match(DIRECTION))
    .find((match) => match !== null)

  if (!amountLine) {
    return null
  }

  const amount = normalizeAmount(amountLine[2] ?? "")
  const type = directionType(amountLine[1] ?? "")

  if (!amount || !type) {
    return null
  }

  const merchant = extractMerchant(parsedLines, type)
  const transactionDate = extractDate(parsedLines)
  const reference = extractReference(parsedLines)
  const accountLast4 = extractAccountLast4(parsedLines)

  if (!merchant || !reference || !accountLast4) {
    return null
  }

  if (parsedLines.some((line) => ON_DATE.test(line)) && !transactionDate) {
    return null
  }

  return {
    type,
    amount,
    currency: "INR",
    merchant,
    transactionDate,
    reference,
    accountLast4,
    rawInput: input,
  }
}

function directionType(word: string): ParsedBankTransaction["type"] | null {
  switch (word.toLowerCase()) {
    case "sent":
    case "debited":
    case "paid":
      return "EXPENSE"
    case "received":
    case "credited":
      return "INCOME"
    case "transferred":
      return "TRANSFER"
    default:
      return null
  }
}

function normalizeAmount(raw: string): string | null {
  const match = raw.match(/^(\d+)(?:\.(\d{1,2}))?$/)

  if (!match) {
    return null
  }

  const whole = (match[1] ?? "").replace(/^0+(?=\d)/, "")
  const fraction = match[2]

  if (!/[1-9]/.test(`${whole}${fraction ?? ""}`)) {
    return null
  }

  return fraction === undefined ? whole : `${whole}.${fraction}`
}

function extractMerchant(
  lines: string[],
  type: ParsedBankTransaction["type"],
): string | null {
  const toLine = lines
    .map((line) => line.match(/^to\s+(.+)$/i))
    .find((match) => match && !isAccountText(match[1] ?? ""))

  if (toLine?.[1]) {
    return cleanMerchant(toLine[1])
  }

  if (type === "INCOME") {
    const fromLine = lines
      .map((line) => line.match(/^from\s+(.+)$/i))
      .find((match) => match && !isAccountText(match[1] ?? ""))

    if (fromLine?.[1]) {
      return cleanMerchant(fromLine[1])
    }
  }

  return null
}

function extractDate(lines: string[]): Date | null {
  for (const line of lines) {
    const match = line.match(ON_DATE)

    if (!match) {
      continue
    }

    const day = Number(match[1])
    const month = Number(match[2])
    const yearToken = match[3] ?? ""
    const year = yearToken.length === 2 ? 2000 + Number(yearToken) : Number(yearToken)

    if (!isValidCalendarDate(year, month, day)) {
      return null
    }

    return new Date(Date.UTC(year, month - 1, day))
  }

  return null
}

function extractReference(lines: string[]): string | null {
  for (const line of lines) {
    const match = line.match(REFERENCE)

    if (match?.[1]) {
      return match[1]
    }
  }

  return null
}

function extractAccountLast4(lines: string[]): string | null {
  for (const line of lines) {
    const match = line.match(ACCOUNT)

    if (match?.[1]) {
      return match[1].slice(-4)
    }
  }

  return null
}

function isAccountText(value: string): boolean {
  return ACCOUNT.test(value) || /\bbank\b/i.test(value)
}

function cleanMerchant(value: string): string | null {
  const merchant = value.trim().replace(/\s+/g, " ")

  if (!merchant || SECURITY.test(merchant) || isAccountText(merchant)) {
    return null
  }

  return merchant
}

export const hdfcBankSmsParser: BankSmsParser = {
  name: "hdfc-bank",
  parse: parseBankTransaction,
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) {
    return false
  }

  const date = new Date(Date.UTC(year, month - 1, day))

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}
