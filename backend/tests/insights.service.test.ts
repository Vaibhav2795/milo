import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "../src/generated/prisma/client.js"

import { InsightsService } from "../src/modules/insights/insights.service.js"
import type { BudgetService } from "../src/modules/budgets/budget.service.js"
import type { FinancialService } from "../src/modules/financial/financial.service.js"
import type { BudgetView } from "../src/modules/budgets/budget.types.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b7e1c2d3-4f5a-6789-abcd-ef0123456789"

function budget(overrides: Partial<BudgetView> & { name: string }): BudgetView {
  return {
    id: overrides.id ?? "d4e5f6a7-b8c9-4012-def0-123456789abc",
    category: { id: "cat-1", name: overrides.name },
    amount: overrides.amount ?? "5000",
    currency: "INR",
    period: "MONTHLY",
    spent: overrides.spent ?? "4200",
    remaining: overrides.remaining ?? "800",
    percentage: overrides.percentage ?? 84,
    isOverBudget: overrides.isOverBudget ?? false,
  }
}

describe("InsightsService", () => {
  let financialService: {
    getMonthlySummary: ReturnType<typeof vi.fn>
    getCategorySummary: ReturnType<typeof vi.fn>
    getMerchantSummary: ReturnType<typeof vi.fn>
  }
  let budgetService: {
    getBudgets: ReturnType<typeof vi.fn>
  }
  let service: InsightsService

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-24T08:00:00.000Z"))

    financialService = {
      getMonthlySummary: vi.fn().mockResolvedValue({
        year: 2026,
        month: 9,
        income: new Prisma.Decimal(50000),
        expenses: new Prisma.Decimal(8750),
        transfers: new Prisma.Decimal(0),
        netSavings: new Prisma.Decimal(41250),
      }),
      getCategorySummary: vi.fn().mockResolvedValue([
        {
          categoryId: "cat-1",
          categoryName: "Food",
          icon: null,
          amount: new Prisma.Decimal(4200),
        },
        {
          categoryId: "cat-2",
          categoryName: "Travel",
          icon: null,
          amount: new Prisma.Decimal(800),
        },
      ]),
      getMerchantSummary: vi.fn().mockResolvedValue([
        {
          merchant: "Swiggy",
          amount: new Prisma.Decimal(1850),
          transactionCount: 6,
        },
        {
          merchant: "Uber",
          amount: new Prisma.Decimal(400),
          transactionCount: 2,
        },
      ]),
    }
    budgetService = {
      getBudgets: vi.fn().mockResolvedValue([]),
    }

    service = new InsightsService(
      financialService as unknown as FinancialService,
      budgetService as unknown as BudgetService,
    )
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("calculates the savings rate from the monthly summary", async () => {
    const insights = await service.getInsights(userId)
    const savings = insights.find((insight) => insight.type === "SAVINGS_RATE")

    expect(savings).toEqual({
      type: "SAVINGS_RATE",
      title: "You're saving 82.5% of your income this month.",
      description: "Your income is ₹50,000 and your expenses are ₹8,750.",
    })
  })

  it("does not generate a savings insight when income is zero", async () => {
    financialService.getMonthlySummary.mockResolvedValue({
      year: 2026,
      month: 9,
      income: new Prisma.Decimal(0),
      expenses: new Prisma.Decimal(0),
      transfers: new Prisma.Decimal(0),
      netSavings: new Prisma.Decimal(0),
    })

    const insights = await service.getInsights(userId)

    expect(insights.some((insight) => insight.type === "SAVINGS_RATE")).toBe(false)
  })

  it("reports total spending from monthly expenses", async () => {
    financialService.getMonthlySummary.mockResolvedValue({
      year: 2026,
      month: 9,
      income: new Prisma.Decimal(0),
      expenses: new Prisma.Decimal(12511),
      transfers: new Prisma.Decimal(0),
      netSavings: new Prisma.Decimal(-12511),
    })

    const insights = await service.getInsights(userId)
    const spending = insights.find((insight) => insight.type === "TOTAL_SPENDING")

    expect(spending?.title).toBe("You've spent ₹12,511 this month.")
  })

  it("selects the highest spending category", async () => {
    const insights = await service.getInsights(userId)

    expect(insights.find((insight) => insight.type === "TOP_CATEGORY")).toEqual({
      type: "TOP_CATEGORY",
      title: "Food is your highest spending category.",
      description: "You've spent ₹4,200 on Food this month.",
    })
  })

  it("selects the highest spending merchant and its transaction count", async () => {
    const insights = await service.getInsights(userId)

    expect(insights.find((insight) => insight.type === "TOP_MERCHANT")).toEqual({
      type: "TOP_MERCHANT",
      title: "Swiggy is your highest-spending merchant.",
      description: "You've spent ₹1,850 across 6 transactions.",
    })
  })

  it("warns when a budget is at least 80 percent used", async () => {
    budgetService.getBudgets.mockResolvedValue([
      budget({ name: "Food", amount: "5000", spent: "4200", percentage: 84 }),
    ])

    const insights = await service.getInsights(userId)

    expect(insights.find((insight) => insight.type === "BUDGET_WARNING")).toEqual({
      type: "BUDGET_WARNING",
      title: "You're close to your Food budget.",
      description: "You've used 84% of your ₹5,000 budget.",
    })
  })

  it("does not warn when a budget is below 80 percent", async () => {
    budgetService.getBudgets.mockResolvedValue([
      budget({ name: "Food", percentage: 79, isOverBudget: false }),
    ])

    const insights = await service.getInsights(userId)

    expect(insights.some((insight) => insight.type === "BUDGET_WARNING")).toBe(false)
    expect(insights.some((insight) => insight.type === "OVER_BUDGET")).toBe(false)
  })

  it("reports an over-budget amount", async () => {
    budgetService.getBudgets.mockResolvedValue([
      budget({
        name: "Food",
        amount: "5000",
        spent: "6200",
        percentage: 100,
        isOverBudget: true,
      }),
    ])

    const insights = await service.getInsights(userId)

    expect(insights.find((insight) => insight.type === "OVER_BUDGET")).toEqual({
      type: "OVER_BUDGET",
      title: "You've exceeded your Food budget.",
      description: "You're ₹1,200 over your ₹5,000 budget.",
    })
    expect(insights.some((insight) => insight.type === "BUDGET_WARNING")).toBe(false)
  })

  it("skips categories with no spending", async () => {
    financialService.getCategorySummary.mockResolvedValue([
      {
        categoryId: null,
        categoryName: "Other",
        icon: null,
        amount: new Prisma.Decimal(0),
      },
    ])

    const insights = await service.getInsights(userId)

    expect(insights.some((insight) => insight.type === "TOP_CATEGORY")).toBe(false)
  })

  it("skips merchants with no spending", async () => {
    financialService.getMerchantSummary.mockResolvedValue([])

    const insights = await service.getInsights(userId)

    expect(insights.some((insight) => insight.type === "TOP_MERCHANT")).toBe(false)
  })

  it("loads the current UTC month only for the requested user", async () => {
    await service.getInsights(otherUserId)

    expect(financialService.getMonthlySummary).toHaveBeenCalledWith(otherUserId, 2026, 9)
    expect(financialService.getCategorySummary).toHaveBeenCalledWith(otherUserId, 2026, 9)
    expect(financialService.getMerchantSummary).toHaveBeenCalledWith(otherUserId, 2026, 9)
    expect(budgetService.getBudgets).toHaveBeenCalledWith(otherUserId)
  })

  it("returns at most 6 insights", async () => {
    budgetService.getBudgets.mockResolvedValue([
      budget({ name: "A", isOverBudget: true, spent: "10", amount: "1", percentage: 100 }),
      budget({ name: "B", isOverBudget: true, spent: "10", amount: "1", percentage: 100 }),
      budget({ name: "C", isOverBudget: true, spent: "10", amount: "1", percentage: 100 }),
      budget({ name: "D", percentage: 80 }),
      budget({ name: "E", percentage: 90 }),
      budget({ name: "F", percentage: 85 }),
      budget({ name: "G", percentage: 81 }),
    ])

    const insights = await service.getInsights(userId)

    expect(insights).toHaveLength(6)
  })

  it("orders insights deterministically", async () => {
    budgetService.getBudgets.mockResolvedValue([
      budget({ name: "Travel", percentage: 81 }),
      budget({
        name: "Food",
        isOverBudget: true,
        spent: "6200",
        amount: "5000",
        percentage: 100,
      }),
    ])

    const insights = await service.getInsights(userId)

    expect(insights.map((insight) => insight.type)).toEqual([
      "OVER_BUDGET",
      "BUDGET_WARNING",
      "TOP_CATEGORY",
      "TOP_MERCHANT",
      "SAVINGS_RATE",
      "TOTAL_SPENDING",
    ])
  })
})
