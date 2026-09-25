import type {
  NormalizedTransactionQuery,
  TransactionQueryInput,
  TransactionQuerySort,
} from "./transaction-query.types.js"

export const DEFAULT_QUERY_LIMIT = 20
export const MAX_QUERY_LIMIT = 100

const AMOUNT = /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/
const SORTS = new Set<TransactionQuerySort>([
  "DATE_DESC",
  "DATE_ASC",
  "AMOUNT_DESC",
  "AMOUNT_ASC",
])

export class TransactionQueryError extends Error {
  readonly statusCode = 400

  constructor(message: string) {
    super(message)
    this.name = "TransactionQueryError"
  }
}

export function normalizeTransactionQuery(
  input: TransactionQueryInput,
): NormalizedTransactionQuery {
  if (!input.userId) {
    throw new TransactionQueryError("userId is required")
  }

  const limit = input.limit ?? DEFAULT_QUERY_LIMIT
  const offset = input.offset ?? 0

  if (!Number.isInteger(limit) || limit <= 0 || limit > MAX_QUERY_LIMIT) {
    throw new TransactionQueryError("Limit must be between 1 and 100")
  }

  if (!Number.isInteger(offset) || offset < 0) {
    throw new TransactionQueryError("Offset must be zero or greater")
  }

  const sortBy = input.sortBy ?? "DATE_DESC"

  if (!SORTS.has(sortBy)) {
    throw new TransactionQueryError("Invalid sort")
  }

  const merchant = normalizeMerchant(input.merchant)
  const dateFrom = normalizeDate(input.dateFrom, "dateFrom")
  const dateTo = normalizeDate(input.dateTo, "dateTo")

  return {
    userId: input.userId,
    ...(merchant !== undefined && { merchant }),
    ...(input.categoryId !== undefined && { categoryId: input.categoryId }),
    ...(input.type !== undefined && { type: input.type }),
    ...(dateFrom !== undefined && { dateFrom }),
    ...(dateTo !== undefined && { dateTo }),
    ...(input.minAmount !== undefined && {
      minAmount: normalizeQueryAmount(input.minAmount),
    }),
    ...(input.maxAmount !== undefined && {
      maxAmount: normalizeQueryAmount(input.maxAmount),
    }),
    sortBy,
    limit,
    offset,
  }
}

function normalizeMerchant(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined
  }

  const trimmed = value.trim()

  if (!trimmed) {
    throw new TransactionQueryError("Invalid merchant")
  }

  return trimmed
}

function normalizeDate(value: Date | undefined, field: string): Date | undefined {
  if (value === undefined) {
    return undefined
  }

  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new TransactionQueryError(`Invalid ${field}`)
  }

  return value
}

function normalizeQueryAmount(value: string | number): string {
  const text = typeof value === "number" ? numberToAmount(value) : value.trim()

  if (text.startsWith("-")) {
    throw new TransactionQueryError("Amount must be zero or greater")
  }

  if (!AMOUNT.test(text)) {
    throw new TransactionQueryError("Invalid amount")
  }

  const [whole = "", fraction = ""] = text.split(".")

  return `${whole}.${fraction.padEnd(2, "0")}`
}

function numberToAmount(value: number): string {
  if (!Number.isFinite(value)) {
    throw new TransactionQueryError("Invalid amount")
  }

  if (Object.is(value, -0)) {
    return "0"
  }

  const text = value.toString()

  if (/e/i.test(text)) {
    throw new TransactionQueryError("Invalid amount")
  }

  return text
}
