import type { ParsedBankTransaction } from "./transaction-input.types.js"

const AMOUNT = /(?:rs\.?|inr|₹)\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?/i
const DATE =
  /(?:\bon\b|date\s*:)\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})(?:[,\s]+(\d{1,2}):(\d{2}))?/i
const NAMED_DATE =
  /(?:\bon\b|date\s*:)?\s*(\d{1,2})[-\s/](jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[-\s/](\d{4}|\d{2})\b/i
const REFERENCE =
  /(?:upi\s+transaction\s+id|upi\s+ref(?:\s+no)?|transaction\s+id|txn\s+id|utr|ref(?:erence)?(?:\s+no)?)\s*:?\s*([A-Za-z0-9]{8,})|\bupi\s*:\s*([A-Za-z0-9]{8,})/i
const ACCOUNT = /(?:a\/c|acct|account)\s+[*xX]*(\d{3,})\b/i
const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
}

export function extractAmount(text: string): string | null {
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

export function extractDate(text: string): Date | null {
  const named = text.match(NAMED_DATE)

  if (named) {
    const month = MONTHS[(named[2] ?? "").slice(0, 3).toLowerCase()]
    const parsed = calendarDate(Number(named[1]), month, named[3] ?? "")

    if (parsed) {
      return parsed
    }
  }

  const match = text.match(DATE)

  if (!match) {
    return null
  }

  return calendarDate(Number(match[1]), Number(match[2]), match[3] ?? "", match[4], match[5])
}

function calendarDate(
  day: number,
  month: number | undefined,
  yearToken: string,
  hourToken?: string,
  minuteToken?: string,
): Date | null {
  if (!month) {
    return null
  }

  const year = yearToken.length === 2 ? 2000 + Number(yearToken) : Number(yearToken)
  const hours = hourToken === undefined ? 0 : Number(hourToken)
  const minutes = minuteToken === undefined ? 0 : Number(minuteToken)
  const date = new Date(Date.UTC(year, month - 1, day, hours, minutes))

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    hours > 23 ||
    minutes > 59
  ) {
    return null
  }

  return date
}

export function extractReference(text: string): string | null {
  const match = text.match(REFERENCE)

  return match?.[1] ?? match?.[2] ?? null
}

export function extractAccountLast4(text: string): string | null {
  const digits = text.match(ACCOUNT)?.[1]

  return digits ? digits.slice(-4) : null
}

export function extractPayee(text: string): string | null {
  const labeled = text.match(
    /\b(?:paid\s+to|merchant|to)\s*:?\s*([A-Za-z][A-Za-z0-9]*)/i,
  )

  if (labeled?.[1] && !/^(?:your|the|a|upi)$/i.test(labeled[1])) {
    return labeled[1].replace(/[.,;:]+$/g, "")
  }

  const purpose = text.match(/\bfor\s+([A-Za-z][A-Za-z0-9]*)/i)

  if (purpose?.[1] && !/^(?:upi|the|a|your)$/i.test(purpose[1])) {
    return purpose[1].replace(/[.,;:]+$/g, "")
  }

  return null
}

export function direction(text: string): ParsedBankTransaction["type"] | null {
  if (/\bcredited\b/i.test(text)) {
    return "INCOME"
  }

  if (/\bdebited\b/i.test(text)) {
    return "EXPENSE"
  }

  return null
}
