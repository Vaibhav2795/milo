import type {
  RecurringFrequency,
  TransactionType,
} from "../../generated/prisma/client.js"

export interface CreateRecurringTransactionInput {
  userId: string
  categoryId?: string | null
  type: TransactionType
  amount: string | number
  currency?: string
  merchant?: string | null
  description?: string | null
  frequency: RecurringFrequency
  nextRunDate: Date
  startDate: Date
  endDate?: Date | null
  isActive?: boolean
}

export interface UpdateRecurringTransactionInput {
  categoryId?: string | null
  type?: TransactionType
  amount?: string | number
  currency?: string
  merchant?: string | null
  description?: string | null
  frequency?: RecurringFrequency
  nextRunDate?: Date
  startDate?: Date
  endDate?: Date | null
  isActive?: boolean
}

export interface GetRecurringTransactionsInput {
  userId: string
  isActive?: boolean
}
