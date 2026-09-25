import { beforeEach, describe, expect, it, vi } from "vitest"

import { Prisma } from "../src/generated/prisma/client.js"
import type { PrismaClient } from "../src/generated/prisma/client.js"
import { TransactionQueryError } from "../src/modules/transactions/transaction-query.validation.js"
import { TransactionRepository } from "../src/modules/transactions/transaction.repository.js"
import { TransactionService } from "../src/modules/transactions/transaction.service.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b8e1c2d3-4f56-4789-a012-3456789abcde"
const foodCategoryId = "49c543cb-4ab0-402f-9b2e-14068b5ec7db"
const travelCategoryId = "11111111-1111-4111-8111-111111111111"

function transaction(overrides: Record<string, unknown> = {}) {
  return {
    id: "22222222-2222-4222-8222-222222222222",
    userId,
    categoryId: foodCategoryId,
    type: "EXPENSE",
    amount: new Prisma.Decimal("850.00"),
    currency: "INR",
    merchant: "Zomato",
    description: null,
    transactionDate: new Date("2026-09-23T00:00:00.000Z"),
    createdAt: new Date("2026-09-23T01:00:00.000Z"),
    source: "MANUAL",
    category: { id: foodCategoryId, name: "Food" },
    ...overrides,
  }
}

describe("transaction query", () => {
  let findMany: ReturnType<typeof vi.fn>
  let count: ReturnType<typeof vi.fn>
  let service: TransactionService

  beforeEach(() => {
    findMany = vi.fn().mockResolvedValue([])
    count = vi.fn().mockResolvedValue(0)
    const prisma = {
      transaction: { findMany, count },
      $transaction: (operations: Promise<unknown>[]) => Promise.all(operations),
    }
    service = new TransactionService(
      new TransactionRepository(prisma as unknown as PrismaClient),
    )
  })

  function queryArgs() {
    const call = findMany.mock.calls[0]
    if (!call) {
      throw new Error("query was not executed")
    }
    return call[0] as {
      where: Record<string, unknown>
      orderBy: unknown
      skip: number
      take: number
    }
  }

  function where() {
    return queryArgs().where
  }

  it("returns the user's transactions", async () => {
    const items = [transaction()]
    findMany.mockResolvedValue(items)
    count.mockResolvedValue(1)

    const result = await service.queryTransactions({ userId })

    expect(result.items).toEqual(items)
    expect(result.total).toBe(1)
    expect(where().userId).toBe(userId)
  })

  it("returns an empty result when the user has no transactions", async () => {
    const result = await service.queryTransactions({ userId })

    expect(result).toEqual({
      items: [],
      total: 0,
      limit: 20,
      offset: 0,
      hasMore: false,
    })
  })

  it("never returns another user's transactions", async () => {
    await service.queryTransactions({
      userId,
      merchant: "Zomato",
      categoryId: foodCategoryId,
      type: "EXPENSE",
      dateFrom: new Date("2026-09-01T00:00:00.000Z"),
      dateTo: new Date("2026-09-30T00:00:00.000Z"),
      minAmount: "100",
      maxAmount: "2000",
    })

    expect(where().userId).toBe(userId)
    expect(JSON.stringify(where())).not.toContain(otherUserId)
    const countCall = count.mock.calls[0]
    if (!countCall) {
      throw new Error("count was not executed")
    }
    expect(countCall[0].where.userId).toBe(userId)
  })

  it("matches an exact merchant", async () => {
    await service.queryTransactions({ userId, merchant: "Zomato" })

    expect(where().merchant).toEqual({
      equals: "Zomato",
      mode: "insensitive",
    })
  })

  it("matches a merchant without regard to case", async () => {
    await service.queryTransactions({ userId, merchant: "zomato" })

    expect(where().merchant).toEqual({
      equals: "zomato",
      mode: "insensitive",
    })
  })

  it("returns an empty result when the merchant does not match", async () => {
    const result = await service.queryTransactions({ userId, merchant: "ZOMATO" })

    expect(where().merchant).toEqual({
      equals: "ZOMATO",
      mode: "insensitive",
    })
    expect(result.items).toEqual([])
  })

  it("filters by category id", async () => {
    await service.queryTransactions({ userId, categoryId: foodCategoryId })

    expect(where().categoryId).toBe(foodCategoryId)
  })

  it("returns an empty result for a non-matching category", async () => {
    const result = await service.queryTransactions({
      userId,
      categoryId: travelCategoryId,
    })

    expect(where().categoryId).toBe(travelCategoryId)
    expect(result.items).toEqual([])
  })

  it.each(["EXPENSE", "INCOME", "TRANSFER"] as const)(
    "filters by %s",
    async (type) => {
      await service.queryTransactions({ userId, type })

      expect(where().type).toBe(type)
    },
  )

  it("filters from dateFrom", async () => {
    const dateFrom = new Date("2026-09-23T00:00:00.000Z")

    await service.queryTransactions({ userId, dateFrom })

    expect(where().transactionDate).toEqual({ gte: dateFrom })
  })

  it("filters through dateTo", async () => {
    const dateTo = new Date("2026-09-23T00:00:00.000Z")

    await service.queryTransactions({ userId, dateTo })

    expect(where().transactionDate).toEqual({ lte: dateTo })
  })

  it("includes a transaction exactly on dateFrom and dateTo", async () => {
    const dateFrom = new Date("2026-09-19T00:00:00.000Z")
    const dateTo = new Date("2026-09-23T00:00:00.000Z")

    await service.queryTransactions({ userId, dateFrom, dateTo })

    expect(where().transactionDate).toEqual({ gte: dateFrom, lte: dateTo })
  })

  it("filters by a minimum amount", async () => {
    await service.queryTransactions({ userId, minAmount: "1000" })

    expect(decimal(where().amount, "gte")).toBe("1000.00")
  })

  it("filters by a maximum amount", async () => {
    await service.queryTransactions({ userId, maxAmount: "5000" })

    expect(decimal(where().amount, "lte")).toBe("5000.00")
  })

  it("filters by an amount range", async () => {
    await service.queryTransactions({
      userId,
      minAmount: "1000",
      maxAmount: "5000",
    })

    expect(decimal(where().amount, "gte")).toBe("1000.00")
    expect(decimal(where().amount, "lte")).toBe("5000.00")
  })

  it("keeps decimal amounts exact", async () => {
    await service.queryTransactions({ userId, minAmount: "1000.50" })

    expect(decimal(where().amount, "gte")).toBe("1000.50")
    expect(where().amount).toMatchObject({
      gte: expect.any(Prisma.Decimal),
    })
  })

  it("accepts a zero amount filter", async () => {
    await service.queryTransactions({ userId, minAmount: 0, maxAmount: "0.00" })

    expect(decimal(where().amount, "gte")).toBe("0.00")
    expect(decimal(where().amount, "lte")).toBe("0.00")
  })

  it("rejects a negative amount", async () => {
    await expect(
      service.queryTransactions({ userId, minAmount: "-1" }),
    ).rejects.toBeInstanceOf(TransactionQueryError)
    expect(findMany).not.toHaveBeenCalled()
  })

  it("rejects a malformed amount", async () => {
    await expect(
      service.queryTransactions({ userId, maxAmount: "12.345" }),
    ).rejects.toThrow("Invalid amount")
    expect(findMany).not.toHaveBeenCalled()
  })

  it("sorts by date descending with a createdAt tie break", async () => {
    await service.queryTransactions({ userId, sortBy: "DATE_DESC" })

    expect(queryArgs().orderBy).toEqual([
      { transactionDate: "desc" },
      { createdAt: "desc" },
    ])
  })

  it("sorts by date ascending with a createdAt tie break", async () => {
    await service.queryTransactions({ userId, sortBy: "DATE_ASC" })

    expect(queryArgs().orderBy).toEqual([
      { transactionDate: "asc" },
      { createdAt: "asc" },
    ])
  })

  it("sorts by amount descending with a date tie break", async () => {
    await service.queryTransactions({ userId, sortBy: "AMOUNT_DESC" })

    expect(queryArgs().orderBy).toEqual([
      { amount: "desc" },
      { transactionDate: "desc" },
    ])
  })

  it("sorts by amount ascending with a date tie break", async () => {
    await service.queryTransactions({ userId, sortBy: "AMOUNT_ASC" })

    expect(queryArgs().orderBy).toEqual([
      { amount: "asc" },
      { transactionDate: "asc" },
    ])
  })

  it("uses date descending when sort is omitted", async () => {
    await service.queryTransactions({ userId })

    expect(queryArgs().orderBy).toEqual([
      { transactionDate: "desc" },
      { createdAt: "desc" },
    ])
  })

  it("defaults the limit to 20 and the offset to 0", async () => {
    const result = await service.queryTransactions({ userId })

    expect(queryArgs().take).toBe(20)
    expect(queryArgs().skip).toBe(0)
    expect(result.limit).toBe(20)
    expect(result.offset).toBe(0)
  })

  it("applies a custom limit", async () => {
    const result = await service.queryTransactions({ userId, limit: 5 })

    expect(queryArgs().take).toBe(5)
    expect(result.limit).toBe(5)
  })

  it("applies an offset", async () => {
    const result = await service.queryTransactions({ userId, offset: 20 })

    expect(queryArgs().skip).toBe(20)
    expect(result.offset).toBe(20)
  })

  it("reports more results when another page exists", async () => {
    findMany.mockResolvedValue([transaction(), transaction({ merchant: "Swiggy" })])
    count.mockResolvedValue(5)

    const result = await service.queryTransactions({ userId, limit: 2 })

    expect(result.hasMore).toBe(true)
  })

  it("reports no further results on the final page", async () => {
    findMany.mockResolvedValue([transaction({ merchant: "Blinkit" })])
    count.mockResolvedValue(3)

    const result = await service.queryTransactions({
      userId,
      limit: 2,
      offset: 2,
    })

    expect(result.hasMore).toBe(false)
  })

  it("rejects a limit above 100", async () => {
    await expect(service.queryTransactions({ userId, limit: 101 })).rejects.toThrow(
      "Limit must be between 1 and 100",
    )
    expect(findMany).not.toHaveBeenCalled()
  })

  it("rejects a limit of zero or less", async () => {
    await expect(service.queryTransactions({ userId, limit: 0 })).rejects.toThrow(
      "Limit must be between 1 and 100",
    )
    await expect(service.queryTransactions({ userId, limit: -1 })).rejects.toThrow(
      "Limit must be between 1 and 100",
    )
  })

  it("rejects a negative offset", async () => {
    await expect(service.queryTransactions({ userId, offset: -1 })).rejects.toThrow(
      "Offset must be zero or greater",
    )
    expect(findMany).not.toHaveBeenCalled()
  })

  it("combines merchant and a date range", async () => {
    const dateFrom = new Date("2026-09-01T00:00:00.000Z")
    const dateTo = new Date("2026-09-30T00:00:00.000Z")

    await service.queryTransactions({
      userId,
      merchant: "Swiggy",
      dateFrom,
      dateTo,
    })

    expect(where()).toMatchObject({
      userId,
      merchant: { equals: "Swiggy", mode: "insensitive" },
      transactionDate: { gte: dateFrom, lte: dateTo },
    })
  })

  it("combines category and a date range", async () => {
    const dateFrom = new Date("2026-09-01T00:00:00.000Z")
    const dateTo = new Date("2026-09-30T00:00:00.000Z")

    await service.queryTransactions({
      userId,
      categoryId: foodCategoryId,
      dateFrom,
      dateTo,
    })

    expect(where()).toMatchObject({
      userId,
      categoryId: foodCategoryId,
      transactionDate: { gte: dateFrom, lte: dateTo },
    })
  })

  it("combines type and a date range", async () => {
    const dateFrom = new Date("2026-09-01T00:00:00.000Z")

    await service.queryTransactions({
      userId,
      type: "INCOME",
      dateFrom,
    })

    expect(where()).toMatchObject({
      userId,
      type: "INCOME",
      transactionDate: { gte: dateFrom },
    })
  })

  it("combines merchant, an amount range, and sorting", async () => {
    await service.queryTransactions({
      userId,
      merchant: "Uber",
      minAmount: "100",
      maxAmount: "800",
      sortBy: "AMOUNT_DESC",
    })

    expect(where().merchant).toEqual({ equals: "Uber", mode: "insensitive" })
    expect(decimal(where().amount, "gte")).toBe("100.00")
    expect(decimal(where().amount, "lte")).toBe("800.00")
    expect(queryArgs().orderBy).toEqual([
      { amount: "desc" },
      { transactionDate: "desc" },
    ])
  })

  it("applies merchant, category, type, dates, and amounts together", async () => {
    const dateFrom = new Date("2026-09-19T00:00:00.000Z")
    const dateTo = new Date("2026-09-23T00:00:00.000Z")

    await service.queryTransactions({
      userId,
      merchant: "Zepto",
      categoryId: foodCategoryId,
      type: "EXPENSE",
      dateFrom,
      dateTo,
      minAmount: "1",
      maxAmount: "2000.50",
      sortBy: "DATE_ASC",
      limit: 10,
      offset: 5,
    })

    expect(where()).toMatchObject({
      userId,
      merchant: { equals: "Zepto", mode: "insensitive" },
      categoryId: foodCategoryId,
      type: "EXPENSE",
      transactionDate: { gte: dateFrom, lte: dateTo },
    })
    expect(decimal(where().amount, "gte")).toBe("1.00")
    expect(decimal(where().amount, "lte")).toBe("2000.50")
    expect(queryArgs().take).toBe(10)
    expect(queryArgs().skip).toBe(5)
  })
})

function decimal(amount: unknown, bound: "gte" | "lte") {
  const value = (amount as { gte?: Prisma.Decimal; lte?: Prisma.Decimal })[bound]
  return value?.toFixed(2)
}
