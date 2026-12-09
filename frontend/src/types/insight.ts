export const INSIGHT_TYPES = [
  "SAVINGS_RATE",
  "TOP_CATEGORY",
  "TOP_MERCHANT",
  "BUDGET_WARNING",
  "OVER_BUDGET",
  "TOTAL_SPENDING",
] as const

export type InsightType = (typeof INSIGHT_TYPES)[number]

export type FinancialInsight = {
  type: InsightType
  title: string
  description: string
}

export type FinancialInsightsResponse = {
  data: FinancialInsight[]
}
