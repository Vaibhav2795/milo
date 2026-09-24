import type { BudgetPeriod } from "../../generated/prisma/client.js"

export interface CreateBudgetInput {
  userId: string
  categoryId: string
  amount: string | number
  currency?: string
  period: BudgetPeriod
  startDate: Date
  endDate: Date
}

export interface UpdateBudgetInput {
  categoryId?: string
  amount?: string | number
  currency?: string
  period?: BudgetPeriod
  startDate?: Date
  endDate?: Date
}

export interface BudgetView {
  id: string
  category: {
    id: string
    name: string
  }
  amount: string
  currency: string
  period: BudgetPeriod
  spent: string
  remaining: string
  percentage: number
  isOverBudget: boolean
}
