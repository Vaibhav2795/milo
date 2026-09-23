import { beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "../src/generated/prisma/client.js"
import type { PrismaClient } from "../src/generated/prisma/client.js"

import { FinancialService } from "../src/modules/financial/financial.service.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"

describe("FinancialService", () => {
  let findMany: ReturnType<typeof vi.fn>
  let service: FinancialService

  beforeEach(() => {
    findMany = vi.fn()
    service = new FinancialService({
      transaction: { findMany },
    } as unknown as PrismaClient)
  })

  it("computes net savings as income minus expenses", async () => {
    findMany.mockResolvedValue([
      { type: "INCOME", amount: new Prisma.Decimal(100000) },
      { type: "EXPENSE", amount: new Prisma.Decimal(5000) },
      { type: "TRANSFER", amount: new Prisma.Decimal(20000) },
    ])

    const summary = await service.getMonthlySummary(userId, 2026, 9)

    expect(summary.income.toString()).toBe("100000")
    expect(summary.expenses.toString()).toBe("5000")
    expect(summary.transfers.toString()).toBe("20000")
    expect(summary.netSavings.toString()).toBe("95000")
  })

  it("does not treat transfers as expenses", async () => {
    findMany.mockResolvedValue([
      { type: "TRANSFER", amount: new Prisma.Decimal(20000) },
    ])

    const summary = await service.getMonthlySummary(userId, 2026, 9)

    expect(summary.expenses.toString()).toBe("0")
    expect(summary.transfers.toString()).toBe("20000")
  })

  it("does not treat transfers as income", async () => {
    findMany.mockResolvedValue([
      { type: "TRANSFER", amount: new Prisma.Decimal(20000) },
    ])

    const summary = await service.getMonthlySummary(userId, 2026, 9)

    expect(summary.income.toString()).toBe("0")
    expect(summary.transfers.toString()).toBe("20000")
  })

  it("does not reduce savings when transfers occur", async () => {
    findMany.mockResolvedValue([
      { type: "INCOME", amount: new Prisma.Decimal(100000) },
      { type: "TRANSFER", amount: new Prisma.Decimal(20000) },
    ])

    const summary = await service.getMonthlySummary(userId, 2026, 9)

    expect(summary.netSavings.toString()).toBe("100000")
  })

  it("aggregates category expenses", async () => {
    findMany.mockResolvedValue([
      {
        amount: new Prisma.Decimal(450),
        category: { id: "cat-1", name: "Food", icon: "🍔" },
      },
      {
        amount: new Prisma.Decimal(300),
        category: { id: "cat-1", name: "Food", icon: "🍔" },
      },
      {
        amount: new Prisma.Decimal(1200),
        category: null,
      },
    ])

    const categories = await service.getCategorySummary(userId, 2026, 9)

    expect(categories).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          categoryName: "Food",
          amount: expect.objectContaining({}),
        }),
        expect.objectContaining({
          categoryName: "Other",
        }),
      ]),
    )

    const food = categories.find((item) => item.categoryName === "Food")
    const other = categories.find((item) => item.categoryName === "Other")

    expect(food?.amount.toString()).toBe("750")
    expect(other?.amount.toString()).toBe("1200")
  })

  it("aggregates merchant expenses", async () => {
    findMany.mockResolvedValue([
      { merchant: "Swiggy", amount: new Prisma.Decimal(450) },
      { merchant: "Swiggy", amount: new Prisma.Decimal(400) },
      { merchant: "Netflix", amount: new Prisma.Decimal(500) },
    ])

    const merchants = await service.getMerchantSummary(userId, 2026, 9)

    const swiggy = merchants.find((item) => item.merchant === "Swiggy")
    const netflix = merchants.find((item) => item.merchant === "Netflix")

    expect(swiggy).toEqual({
      merchant: "Swiggy",
      amount: expect.any(Prisma.Decimal),
      transactionCount: 2,
    })
    expect(swiggy?.amount.toString()).toBe("850")
    expect(netflix?.amount.toString()).toBe("500")
    expect(netflix?.transactionCount).toBe(1)
  })
})
