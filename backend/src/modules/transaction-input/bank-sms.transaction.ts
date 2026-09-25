import type { ParsedBankTransaction } from "./transaction-input.types.js"

const MERCHANT_MAX_LENGTH = 255
const AMOUNT = /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/
const TYPES = new Set(["EXPENSE", "INCOME", "TRANSFER"])

export type NormalizedBankTransaction = {
  type: "EXPENSE" | "INCOME" | "TRANSFER"
  amount: string
  currency: string
  merchant: string | null
  transactionDate: Date | null
  reference: string | null
  accountLast4: string | null
  rawInput: string
}

export function normalizeParsedBankTransaction(
  input: ParsedBankTransaction,
): NormalizedBankTransaction | null {
  if (!TYPES.has(input.type)) {
    return null
  }

  const amount = normalizeAmount(input.amount)

  if (!amount) {
    return null
  }

  if (input.transactionDate != null && Number.isNaN(input.transactionDate.getTime())) {
    return null
  }

  const merchant = normalizeMerchantField(input.merchant)

  if (merchant === undefined) {
    return null
  }

  const accountLast4 = input.accountLast4?.trim() ?? null

  if (accountLast4 && !/^\d{3,4}$/.test(accountLast4)) {
    return null
  }

  return {
    type: input.type,
    amount,
    currency: input.currency?.trim() || "INR",
    merchant,
    transactionDate: input.transactionDate,
    reference: normalizeReference(input.reference),
    accountLast4,
    rawInput: input.rawInput,
  }
}

function normalizeAmount(value: string): string | null {
  const trimmed = value.trim()

  if (!AMOUNT.test(trimmed)) {
    return null
  }

  const [whole = "", fraction = ""] = trimmed.split(".")

  if (!/[1-9]/.test(`${whole}${fraction}`)) {
    return null
  }

  return `${whole}.${fraction.padEnd(2, "0")}`
}

function normalizeMerchantField(value: string | null): string | null | undefined {
  if (value == null) {
    return null
  }

  const trimmed = value.trim()

  if (!trimmed) {
    return null
  }

  if (trimmed.length > MERCHANT_MAX_LENGTH) {
    return undefined
  }

  return trimmed
}

function normalizeReference(value: string | null): string | null {
  if (value == null) {
    return null
  }

  const cleaned = value.trim().replace(/^[.,;:]+|[.,;:]+$/g, "")

  return cleaned || null
}
