import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "../src/generated/prisma/client.js"

import { DashboardService } from "../src/modules/dashboard/dashboard.service.js"
import type { FinancialService } from "../src/modules/financial/financial.service.js"
import type { BudgetService } from "../src/modules/budgets/budget.service.js"
import type { TransactionService } from "../src/modules/transactions/transaction.service.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b7e1c2d3-4f5a-6789-abcd-ef0123456789"

describe("DashboardService", () => {
  let financialService: {
    getMonthlySummary: ReturnType<typeof vi.fn>
  }
  let budgetService: {
    getBudgets: ReturnType<typeof vi.fn>
  }
  let transactionService: {
    getTransactions: ReturnType<typeof vi.fn>
  }
  let service: DashboardService

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-24T08:00:00.000Z"))

    financialService = {
      getMonthlySummary: vi.fn().mockResolvedValue({
        year: 2026,
        month: 9,
        income: new Prisma.Decimal(100000),
        expenses: new Prisma.Decimal(5000),
        transfers: new Prisma.Decimal(20000),
        netSavings: new Prisma.Decimal(95000),
      }),
    }
    budgetService = {
      getBudgets: vi.fn().mockResolvedValue([
        {
          id: "d4e5f6a7-b8c9-4012-def0-123456789abc",
          category: { id: "cat-1", name: "Food" },
          amount: "10000",
          currency: "INR",
          period: "MONTHLY",
          spent: "4200",
          remaining: "5800",
          percentage: 42,
          isOverBudget: false,
        },
      ]),
    }
    transactionService = {
      getTransactions: vi.fn().mockResolvedValue({
        transactions: [
          {
            id: "49c543cb-4ab0-402f-9b2e-14068b5ec7db",
            merchant: "Swiggy",
            amount: new Prisma.Decimal(450),
            type: "EXPENSE",
            category: { id: "cat-1", name: "Food" },
            transactionDate: new Date("2026-09-15T10:00:00.000Z"),
          },
        ],
        total: 1,
      }),
    }

    service = new DashboardService(
      financialService as unknown as FinancialService,
      budgetService as unknown as BudgetService,
      transactionService as unknown as TransactionService,
    )
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("returns the current month totals as decimal strings", async () => {
    const overview = await service.getOverview(userId)

    expect(financialService.getMonthlySummary).toHaveBeenCalledWith(userId, 2026, 9)
    expect(overview.month).toEqual({
      income: "100000",
      expenses: "5000",
      transfers: "20000",
      savings: "95000",
    })
  })

  it("reuses budget calculations", async () => {
    const overview = await service.getOverview(userId)

    expect(budgetService.getBudgets).toHaveBeenCalledWith(userId)
    expect(overview.budgets).toEqual([
      {
        category: "Food",
        budget: "10000",
        spent: "4200",
        percentage: 42,
        isOverBudget: false,
      },
    ])
  })

  it("returns the latest 5 transactions for the user", async () => {
    const overview = await service.getOverview(userId)

    expect(transactionService.getTransactions).toHaveBeenCalledWith({
      userId,
      page: 1,
      limit: 5,
    })
    expect(overview.recentTransactions).toEqual([
      {
        id: "49c543cb-4ab0-402f-9b2e-14068b5ec7db",
        merchant: "Swiggy",
        amount: "450",
        type: "EXPENSE",
        category: "Food",
        transactionDate: "2026-09-15T10:00:00.000Z",
      },
    ])
  })

  it("uses null when a transaction has no category", async () => {
    transactionService.getTransactions.mockResolvedValue({
      transactions: [
        {
          id: "49c543cb-4ab0-402f-9b2e-14068b5ec7db",
          merchant: null,
          amount: new Prisma.Decimal(100),
          type: "INCOME",
          category: null,
          transactionDate: new Date("2026-09-01T00:00:00.000Z"),
        },
      ],
      total: 1,
    })

    const overview = await service.getOverview(userId)

    expect(overview.recentTransactions[0]).toMatchObject({
      merchant: null,
      category: null,
      amount: "100",
    })
  })

  it("loads data only for the requested user", async () => {
    await service.getOverview(otherUserId)

    expect(financialService.getMonthlySummary).toHaveBeenCalledWith(
      otherUserId,
      2026,
      9,
    )
    expect(budgetService.getBudgets).toHaveBeenCalledWith(otherUserId)
    expect(transactionService.getTransactions).toHaveBeenCalledWith({
      userId: otherUserId,
      page: 1,
      limit: 5,
    })
  })
})
