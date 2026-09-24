import { Prisma } from "../../generated/prisma/client.js"

import type { BudgetService } from "../budgets/budget.service.js"
import type { FinancialService } from "../financial/financial.service.js"

export type InsightType =
  | "SAVINGS_RATE"
  | "TOP_CATEGORY"
  | "TOP_MERCHANT"
  | "BUDGET_WARNING"
  | "OVER_BUDGET"
  | "TOTAL_SPENDING"

export type FinancialInsight = {
  type: InsightType
  title: string
  description: string
}

const MAX_INSIGHTS = 6

function groupIndian(whole: string): string {
  if (whole.length <= 3) {
    return whole
  }

  const head = whole.slice(0, -3)
  const tail = whole.slice(-3)
  const groupedHead = head.replace(/\B(?=(\d{2})+(?!\d))/g, ",")

  return `${groupedHead},${tail}`
}

function formatInr(value: Prisma.Decimal): string {
  const negative = value.isNegative()
  const [whole, fraction] = value.abs().toFixed(2).split(".")
  const amount = `${groupIndian(whole ?? "0")}${fraction === "00" ? "" : `.${fraction}`}`

  return `${negative ? "-" : ""}₹${amount}`
}

function formatPercent(savings: Prisma.Decimal, income: Prisma.Decimal): string {
  const scaled = savings
    .div(income)
    .mul(100)
    .toDecimalPlaces(1, Prisma.Decimal.ROUND_HALF_UP)
  const text = scaled.toFixed(1)

  return text.endsWith(".0") ? text.slice(0, -2) : text
}

function formatPercentage(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

export class InsightsService {
  constructor(
    private readonly financialService: FinancialService,
    private readonly budgetService: BudgetService,
  ) {}

  async getInsights(userId: string, now = new Date()): Promise<FinancialInsight[]> {
    const year = now.getUTCFullYear()
    const month = now.getUTCMonth() + 1

    const [summary, categories, merchants, budgets] = await Promise.all([
      this.financialService.getMonthlySummary(userId, year, month),
      this.financialService.getCategorySummary(userId, year, month),
      this.financialService.getMerchantSummary(userId, year, month),
      this.budgetService.getBudgets(userId),
    ])

    const insights: FinancialInsight[] = []

    const overBudget = budgets
      .filter((budget) => budget.isOverBudget)
      .sort((a, b) => a.category.name.localeCompare(b.category.name))

    for (const budget of overBudget) {
      const spent = new Prisma.Decimal(budget.spent)
      const limit = new Prisma.Decimal(budget.amount)
      const over = spent.sub(limit)

      insights.push({
        type: "OVER_BUDGET",
        title: `You've exceeded your ${budget.category.name} budget.`,
        description: `You're ${formatInr(over)} over your ${formatInr(limit)} budget.`,
      })
    }

    const warnings = budgets
      .filter((budget) => !budget.isOverBudget && budget.percentage >= 80)
      .sort((a, b) => a.category.name.localeCompare(b.category.name))

    for (const budget of warnings) {
      insights.push({
        type: "BUDGET_WARNING",
        title: `You're close to your ${budget.category.name} budget.`,
        description: `You've used ${formatPercentage(budget.percentage)}% of your ${formatInr(new Prisma.Decimal(budget.amount))} budget.`,
      })
    }

    const topCategory = categories
      .filter((category) => category.amount.gt(0))
      .sort((a, b) => {
        const difference = b.amount.comparedTo(a.amount)
        return difference === 0
          ? a.categoryName.localeCompare(b.categoryName)
          : difference
      })[0]

    if (topCategory) {
      insights.push({
        type: "TOP_CATEGORY",
        title: `${topCategory.categoryName} is your highest spending category.`,
        description: `You've spent ${formatInr(topCategory.amount)} on ${topCategory.categoryName} this month.`,
      })
    }

    const topMerchant = merchants
      .filter((merchant) => merchant.amount.gt(0))
      .sort((a, b) => {
        const difference = b.amount.comparedTo(a.amount)
        return difference === 0
          ? a.merchant.localeCompare(b.merchant)
          : difference
      })[0]

    if (topMerchant) {
      const noun = topMerchant.transactionCount === 1 ? "transaction" : "transactions"

      insights.push({
        type: "TOP_MERCHANT",
        title: `${topMerchant.merchant} is your highest-spending merchant.`,
        description: `You've spent ${formatInr(topMerchant.amount)} across ${topMerchant.transactionCount} ${noun}.`,
      })
    }

    const income = new Prisma.Decimal(summary.income)
    const expenses = new Prisma.Decimal(summary.expenses)
    const savings = new Prisma.Decimal(summary.netSavings)

    if (income.gt(0)) {
      insights.push({
        type: "SAVINGS_RATE",
        title: `You're saving ${formatPercent(savings, income)}% of your income this month.`,
        description: `Your income is ${formatInr(income)} and your expenses are ${formatInr(expenses)}.`,
      })
    }

    insights.push({
      type: "TOTAL_SPENDING",
      title: `You've spent ${formatInr(expenses)} this month.`,
      description: `Your recorded expenses for this month are ${formatInr(expenses)}.`,
    })

    const seen = new Set<string>()

    return insights
      .filter((insight) => {
        const key = `${insight.type}:${insight.title}`
        if (seen.has(key)) {
          return false
        }
        seen.add(key)
        return true
      })
      .slice(0, MAX_INSIGHTS)
  }
}
