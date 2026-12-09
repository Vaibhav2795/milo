import type { TransactionType } from "./dashboard"

export type TransactionCategory = {
  id: string
  name: string
  slug: string
  icon: string | null
  createdAt: string
  updatedAt: string
}

export type TransactionRecord = {
  id: string
  userId: string
  categoryId: string | null
  type: TransactionType
  amount: string
  currency: string
  merchant: string | null
  description: string | null
  transactionDate: string
  source: "TELEGRAM" | "WEB" | "MANUAL"
  sourceMessageId: string | null
  rawInput: string | null
  createdAt: string
  updatedAt: string
  category: TransactionCategory | null
}

export type TransactionListMeta = {
  page: number
  limit: number
  total: number
}

export type TransactionListResponse = {
  data: TransactionRecord[]
  meta: TransactionListMeta
}

export type TransactionResponse = {
  data: TransactionRecord
}

export type TransactionListQuery = {
  page: number
  limit: number
  type?: TransactionType
  categoryId?: string
  from?: string
  to?: string
}

export type UpdateTransactionBody = {
  merchant?: string | null
  amount?: string
  type?: TransactionType
  categoryId?: string | null
  description?: string | null
  transactionDate?: string
}

export type CreateTransactionBody = {
  type: TransactionType
  amount: string
  currency: "INR"
  merchant: string | null
  categoryId: string | null
  description: string | null
  transactionDate: string
  source: "WEB"
  sourceMessageId: null
  rawInput: null
}

export type FinancialSummary = {
  year: number
  month: number
  income: string
  expenses: string
  transfers: string
  netSavings: string
}
