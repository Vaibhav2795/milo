import type { BudgetService } from "../budgets/budget.service.js"
import type { FinancialService } from "../financial/financial.service.js"
import type { TransactionService } from "../transactions/transaction.service.js"

type Money = { toString(): string }

type RecentTransaction = {
  id: string
  merchant: string | null
  amount: Money
  type: string
  category: { name: string } | null
  transactionDate: Date
}

export class DashboardService {
  constructor(
    private readonly financialService: FinancialService,
    private readonly budgetService: BudgetService,
    private readonly transactionService: TransactionService,
  ) {}

  async getOverview(userId: string) {
    const now = new Date()
    const year = now.getUTCFullYear()
    const month = now.getUTCMonth() + 1

    const [summary, budgets, transactions] = await Promise.all([
      this.financialService.getMonthlySummary(userId, year, month),
      this.budgetService.getBudgets(userId),
      this.transactionService.getTransactions({
        userId,
        page: 1,
        limit: 5,
      }),
    ])

    return {
      month: {
        income: summary.income.toString(),
        expenses: summary.expenses.toString(),
        transfers: summary.transfers.toString(),
        savings: summary.netSavings.toString(),
      },
      budgets: budgets.map((budget) => ({
        category: budget.category.name,
        budget: budget.amount,
        spent: budget.spent,
        percentage: budget.percentage,
        isOverBudget: budget.isOverBudget,
      })),
      recentTransactions: transactions.transactions.map((transaction) => {
        const item = transaction as RecentTransaction

        return {
          id: item.id,
          merchant: item.merchant,
          amount: item.amount.toString(),
          type: item.type,
          category: item.category?.name ?? null,
          transactionDate: item.transactionDate.toISOString(),
        }
      }),
    }
  }
}
