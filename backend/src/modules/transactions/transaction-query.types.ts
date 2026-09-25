import type { TransactionType } from "../../generated/prisma/client.js"

export type TransactionQuerySort =
  | "DATE_DESC"
  | "DATE_ASC"
  | "AMOUNT_DESC"
  | "AMOUNT_ASC"

export interface TransactionQueryInput {
  userId: string
  merchant?: string
  categoryId?: string
  type?: TransactionType
  dateFrom?: Date
  dateTo?: Date
  minAmount?: string | number
  maxAmount?: string | number
  sortBy?: TransactionQuerySort
  limit?: number
  offset?: number
}

export interface NormalizedTransactionQuery {
  userId: string
  merchant?: string
  categoryId?: string
  type?: TransactionType
  dateFrom?: Date
  dateTo?: Date
  minAmount?: string
  maxAmount?: string
  sortBy: TransactionQuerySort
  limit: number
  offset: number
}

export interface TransactionQueryResult<T> {
  items: T[]
  total: number
  limit: number
  offset: number
  hasMore: boolean
}
