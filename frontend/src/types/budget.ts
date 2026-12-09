export type BudgetCategory = {
  id: string
  name: string
}

/** Fields the budget API actually returns. Dates are accepted on write, not returned on read. */
export type Budget = {
  id: string
  category: BudgetCategory
  amount: string
  currency: string
  period: "MONTHLY"
  spent: string
  remaining: string
  percentage: number
  isOverBudget: boolean
}

export type BudgetResponse = {
  data: Budget
}

export type BudgetListResponse = {
  data: Budget[]
}

export type CreateBudgetBody = {
  categoryId: string
  amount: string
  currency: string
  period: "MONTHLY"
  startDate: string
  endDate: string
}

export type UpdateBudgetBody = {
  amount?: string
  startDate?: string
  endDate?: string
}
