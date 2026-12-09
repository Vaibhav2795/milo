import { formatInr } from "./formatInr"
import type { DashboardOverview } from "../types/dashboard"

export type InsightTone = "savings" | "spending" | "warning" | "over" | "empty"

export type Insight = {
  id: string
  tone: InsightTone
  text: string
}

function toPaise(amount: string): bigint | null {
  const match = amount.trim().match(/^(-?)(\d+)(?:\.(\d+))?$/)
  if (!match) return null
  const sign = match[1] === "-" ? -1n : 1n
  const whole = BigInt(match[2] ?? "0")
  const fraction = (match[3] ?? "").padEnd(2, "0").slice(0, 2)
  return sign * (whole * 100n + BigInt(fraction || "0"))
}

function formatPaise(paise: bigint): string {
  const negative = paise < 0n
  const abs = negative ? -paise : paise
  const whole = abs / 100n
  const fraction = abs % 100n
  const amount = fraction === 0n ? `${whole}` : `${whole}.${fraction.toString().padStart(2, "0")}`
  return formatInr(negative ? `-${amount}` : amount)
}

function formatRate(savings: bigint, income: bigint): string {
  const hundredths = (savings * 10000n) / income
  const whole = hundredths / 100n
  const fraction = hundredths % 100n
  return `${whole}.${fraction.toString().padStart(2, "0")}`
}

export function buildInsights(overview: DashboardOverview): Insight[] {
  const insights: Insight[] = []
  const income = toPaise(overview.month.income)
  const savings = toPaise(overview.month.savings)

  if (income !== null && savings !== null && income > 0n) {
    insights.push({
      id: "savings-rate",
      tone: "savings",
      text: `You're saving ${formatRate(savings, income)}% of your income this month.`,
    })
  }

  insights.push({
    id: "spending",
    tone: "spending",
    text: `You've spent ${formatInr(overview.month.expenses)} this month.`,
  })

  if (overview.budgets.length === 0) {
    insights.push({
      id: "budgets-empty",
      tone: "empty",
      text: "Set your first budget to start tracking your spending.",
    })
    return insights
  }

  for (const budget of overview.budgets) {
    if (budget.isOverBudget) {
      const spent = toPaise(budget.spent)
      const limit = toPaise(budget.budget)
      const over = spent !== null && limit !== null ? spent - limit : null
      const overLabel = over !== null && over > 0n ? formatPaise(over) : null
      insights.push({
        id: `budget-over-${budget.category}`,
        tone: "over",
        text: overLabel
          ? `You've exceeded your ${budget.category} budget by ${overLabel}.`
          : `You've exceeded your ${budget.category} budget.`,
      })
      continue
    }

    if (budget.percentage >= 80) {
      insights.push({
        id: `budget-close-${budget.category}`,
        tone: "warning",
        text: `You're close to your ${budget.category} budget.`,
      })
    }
  }

  return insights
}
