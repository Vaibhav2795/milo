export type RecurringFrequency = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"

export type RecurringTransactionType = "EXPENSE" | "INCOME" | "TRANSFER"

export type RecurringCategory = {
  id: string
  name: string
}

export type RecurringTransaction = {
  id: string
  userId: string
  categoryId: string | null
  type: RecurringTransactionType
  amount: string
  currency: string
  merchant: string | null
  description: string | null
  frequency: RecurringFrequency
  nextRunDate: string
  startDate: string
  endDate: string | null
  isActive: boolean
  category: RecurringCategory | null
  createdAt: string
  updatedAt: string
}

export type RecurringListResponse = {
  data: RecurringTransaction[]
  meta: { total: number }
}

export type RecurringResponse = {
  data: RecurringTransaction
}

export type CreateRecurringBody = {
  type: RecurringTransactionType
  amount: string
  currency: string
  merchant: string | null
  categoryId: string | null
  description: string | null
  frequency: RecurringFrequency
  nextRunDate: string
  startDate: string
  endDate: string | null
  isActive: boolean
}

export type UpdateRecurringBody = Partial<CreateRecurringBody>

export type RecurringFilter = "all" | "active" | "paused"
