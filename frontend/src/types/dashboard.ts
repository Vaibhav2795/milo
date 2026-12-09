export type TransactionType = "EXPENSE" | "INCOME" | "TRANSFER"

export type DashboardMonth = {
  income: string
  expenses: string
  transfers: string
  savings: string
}

export type DashboardBudget = {
  category: string
  budget: string
  spent: string
  percentage: number
  isOverBudget: boolean
}

export type DashboardTransaction = {
  id: string
  merchant: string | null
  amount: string
  type: TransactionType
  category: string | null
  transactionDate: string
}

export type DashboardOverview = {
  month: DashboardMonth
  budgets: DashboardBudget[]
  recentTransactions: DashboardTransaction[]
}
