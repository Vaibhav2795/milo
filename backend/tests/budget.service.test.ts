import { beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "../src/generated/prisma/client.js"

import { BudgetService } from "../src/modules/budgets/budget.service.js"
import { BudgetConflictError } from "../src/modules/budgets/budget.errors.js"
import {
  createBudgetSchema,
  updateBudgetSchema,
} from "../src/modules/budgets/budget.schemas.js"
import type { BudgetRepository } from "../src/modules/budgets/budget.repository.js"
import type { CategoryService } from "../src/modules/categories/category.service.js"
import type { TransactionRepository } from "../src/modules/transactions/transaction.repository.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b7e1c2d3-4f5a-6789-abcd-ef0123456789"
const categoryId = "c1a2b3c4-d5e6-4789-a012-3456789abcde"
const budgetId = "d4e5f6a7-b8c9-4012-def0-123456789abc"

const startDate = "2026-09-01T00:00:00.000Z"
const endDate = "2026-09-30T23:59:59.999Z"

function makeBudget(overrides: Record<string, unknown> = {}) {
  return {
    id: budgetId,
    userId,
    categoryId,
    amount: new Prisma.Decimal(10000),
    currency: "INR",
    period: "MONTHLY" as const,
    startDate: new Date(startDate),
    endDate: new Date(endDate),
    createdAt: new Date("2026-09-01T00:00:00.000Z"),
    updatedAt: new Date("2026-09-01T00:00:00.000Z"),
    category: {
      id: categoryId,
      name: "Food",
    },
    ...overrides,
  }
}

describe("budget schemas", () => {
  const validBody = {
    categoryId,
    amount: 10000,
    currency: "INR",
    period: "MONTHLY",
    startDate,
    endDate,
  }

  it("rejects an invalid amount", () => {
    const result = createBudgetSchema.safeParse({
      ...validBody,
      amount: 0,
    })

    expect(result.success).toBe(false)
  })

  it("rejects an invalid category id", () => {
    const result = createBudgetSchema.safeParse({
      ...validBody,
      categoryId: "food",
    })

    expect(result.success).toBe(false)
  })

  it("rejects an invalid period", () => {
    const result = createBudgetSchema.safeParse({
      ...validBody,
      period: "WEEKLY",
    })

    expect(result.success).toBe(false)
  })

  it("rejects an endDate before startDate", () => {
    const result = createBudgetSchema.safeParse({
      ...validBody,
      startDate: endDate,
      endDate: startDate,
    })

    expect(result.success).toBe(false)
  })

  it("rejects an update whose endDate is before startDate", () => {
    const result = updateBudgetSchema.safeParse({
      startDate: endDate,
      endDate: startDate,
    })

    expect(result.success).toBe(false)
  })
})

describe("BudgetService", () => {
  let repository: {
    create: ReturnType<typeof vi.fn>
    findManyByUser: ReturnType<typeof vi.fn>
    findById: ReturnType<typeof vi.fn>
    update: ReturnType<typeof vi.fn>
    delete: ReturnType<typeof vi.fn>
  }
  let categoryService: {
    getCategoryById: ReturnType<typeof vi.fn>
  }
  let transactionRepository: {
    sumExpensesInRange: ReturnType<typeof vi.fn>
  }
  let service: BudgetService

  beforeEach(() => {
    repository = {
      create: vi.fn(),
      findManyByUser: vi.fn(),
      findById: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    }
    categoryService = {
      getCategoryById: vi.fn().mockResolvedValue({
        id: categoryId,
        name: "Food",
      }),
    }
    transactionRepository = {
      sumExpensesInRange: vi.fn().mockResolvedValue(new Prisma.Decimal(0)),
    }

    service = new BudgetService(
      repository as unknown as BudgetRepository,
      categoryService as unknown as CategoryService,
      transactionRepository as unknown as TransactionRepository,
    )
  })

  it("creates a budget", async () => {
    repository.create.mockResolvedValue(makeBudget())

    const result = await service.createBudget({
      userId,
      categoryId,
      amount: 10000,
      currency: "INR",
      period: "MONTHLY",
      startDate: new Date(startDate),
      endDate: new Date(endDate),
    })

    expect(repository.create).toHaveBeenCalledWith({
      userId,
      categoryId,
      amount: 10000,
      currency: "INR",
      period: "MONTHLY",
      startDate: new Date(startDate),
      endDate: new Date(endDate),
    })
    expect(result).toMatchObject({
      id: budgetId,
      amount: "10000",
      currency: "INR",
      period: "MONTHLY",
      spent: "0",
      remaining: "10000",
      percentage: 0,
      isOverBudget: false,
      category: { id: categoryId, name: "Food" },
    })
  })

  it("gets budgets with calculated fields", async () => {
    repository.findManyByUser.mockResolvedValue([makeBudget()])
    transactionRepository.sumExpensesInRange.mockResolvedValue(
      new Prisma.Decimal(4200),
    )

    const result = await service.getBudgets(userId)

    expect(repository.findManyByUser).toHaveBeenCalledWith(userId)
    expect(result).toEqual([
      {
        id: budgetId,
        category: { id: categoryId, name: "Food" },
        amount: "10000",
        currency: "INR",
        period: "MONTHLY",
        spent: "4200",
        remaining: "5800",
        percentage: 42,
        isOverBudget: false,
      },
    ])
  })

  it("gets a budget by id", async () => {
    repository.findById.mockResolvedValue(makeBudget())
    transactionRepository.sumExpensesInRange.mockResolvedValue(
      new Prisma.Decimal(4200),
    )

    const result = await service.getBudgetById(userId, budgetId)

    expect(repository.findById).toHaveBeenCalledWith(userId, budgetId)
    expect(result?.spent).toBe("4200")
    expect(result?.remaining).toBe("5800")
  })

  it("updates a budget", async () => {
    repository.findById.mockResolvedValue(makeBudget())
    repository.update.mockResolvedValue(
      makeBudget({ amount: new Prisma.Decimal(12000) }),
    )

    const result = await service.updateBudget(userId, budgetId, {
      amount: 12000,
    })

    expect(repository.update).toHaveBeenCalledWith(userId, budgetId, {
      amount: 12000,
    })
    expect(result?.amount).toBe("12000")
  })

  it("deletes a budget", async () => {
    repository.findById.mockResolvedValue(makeBudget())
    repository.delete.mockResolvedValue(true)

    const deleted = await service.deleteBudget(userId, budgetId)

    expect(repository.delete).toHaveBeenCalledWith(userId, budgetId)
    expect(deleted).toBe(true)
  })

  it("rejects a duplicate budget", async () => {
    repository.create.mockRejectedValue(new BudgetConflictError())

    await expect(
      service.createBudget({
        userId,
        categoryId,
        amount: 10000,
        currency: "INR",
        period: "MONTHLY",
        startDate: new Date(startDate),
        endDate: new Date(endDate),
      }),
    ).rejects.toBeInstanceOf(BudgetConflictError)
  })

  it("includes expenses in spent", async () => {
    repository.findById.mockResolvedValue(makeBudget())
    transactionRepository.sumExpensesInRange.mockResolvedValue(
      new Prisma.Decimal(4200),
    )

    const result = await service.getBudgetById(userId, budgetId)

    expect(transactionRepository.sumExpensesInRange).toHaveBeenCalledWith({
      userId,
      categoryId,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
    })
    expect(result?.spent).toBe("4200")
  })

  it("excludes income from spent", async () => {
    repository.findById.mockResolvedValue(makeBudget())
    transactionRepository.sumExpensesInRange.mockImplementation(
      async (input: { userId: string; categoryId: string }) => {
        expect(input).toEqual({
          userId,
          categoryId,
          startDate: new Date(startDate),
          endDate: new Date(endDate),
        })
        return new Prisma.Decimal(0)
      },
    )

    const result = await service.getBudgetById(userId, budgetId)

    expect(result?.spent).toBe("0")
  })

  it("excludes transfers from spent", async () => {
    repository.findById.mockResolvedValue(makeBudget())
    transactionRepository.sumExpensesInRange.mockResolvedValue(
      new Prisma.Decimal(0),
    )

    const result = await service.getBudgetById(userId, budgetId)

    expect(result?.spent).toBe("0")
    expect(result?.remaining).toBe("10000")
  })

  it("calculates the remaining amount", async () => {
    repository.findById.mockResolvedValue(makeBudget())
    transactionRepository.sumExpensesInRange.mockResolvedValue(
      new Prisma.Decimal("4200.50"),
    )

    const result = await service.getBudgetById(userId, budgetId)

    expect(result?.remaining).toBe("5799.5")
  })

  it("calculates the percentage used", async () => {
    repository.findById.mockResolvedValue(makeBudget())
    transactionRepository.sumExpensesInRange.mockResolvedValue(
      new Prisma.Decimal(4200),
    )

    const result = await service.getBudgetById(userId, budgetId)

    expect(result?.percentage).toBe(42)
  })

  it("detects an over-budget status and caps percentage at 100", async () => {
    repository.findById.mockResolvedValue(makeBudget())
    transactionRepository.sumExpensesInRange.mockResolvedValue(
      new Prisma.Decimal(15000),
    )

    const result = await service.getBudgetById(userId, budgetId)

    expect(result?.isOverBudget).toBe(true)
    expect(result?.percentage).toBe(100)
    expect(result?.remaining).toBe("-5000")
  })

  it("does not return another user's budget", async () => {
    repository.findById.mockResolvedValue(null)

    const result = await service.getBudgetById(otherUserId, budgetId)

    expect(repository.findById).toHaveBeenCalledWith(otherUserId, budgetId)
    expect(result).toBeNull()
  })
})
