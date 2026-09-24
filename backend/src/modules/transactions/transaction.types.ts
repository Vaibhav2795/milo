import type {
  TransactionSource,
  TransactionType,
} from "../../generated/prisma/client.js"

export interface CreateTransactionInput {
  userId: string
  categoryId?: string | null

  type: TransactionType

  amount: string | number

  currency?: string

  merchant?: string | null
  description?: string | null

  transactionDate?: Date

  source: TransactionSource

  sourceMessageId?: string | null
  rawInput?: string | null

  recurringTransactionId?: string | null
  recurringOccurrenceDate?: Date | null
}

export interface UpdateTransactionInput {
  categoryId?: string | null
  type?: TransactionType
  amount?: string | number
  currency?: string
  merchant?: string | null
  description?: string | null
  transactionDate?: Date
}

export interface GetTransactionsInput {
  userId: string
  page: number
  limit: number
  type?: TransactionType
  categoryId?: string
  from?: Date
  to?: Date
}
