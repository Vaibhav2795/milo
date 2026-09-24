import { beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "../src/generated/prisma/client.js"

import { RecurringTransactionRepository } from "../src/modules/recurring-transactions/recurring-transaction.repository.js"
import {
  createRecurringTransactionSchema,
  recurringTransactionQuerySchema,
} from "../src/modules/recurring-transactions/recurring-transaction.schemas.js"
import { RecurringTransactionService } from "../src/modules/recurring-transactions/recurring-transaction.service.js"
import type { CreateRecurringTransactionInput } from "../src/modules/recurring-transactions/recurring-transaction.types.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b7e1c2d3-4f5a-6789-abcd-ef0123456789"
const categoryId = "c1a2b3c4-d5e6-4789-a012-3456789abcde"
const recurringId = "d4e5f6a7-b8c9-4012-def0-123456789abc"

const nextRunDate = new Date("2026-10-01T00:00:00.000Z")
const startDate = new Date("2026-09-01T00:00:00.000Z")

const category = {
  id: categoryId,
  name: "Food",
  slug: "food",
  icon: "🍔",
}

function makeRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: recurringId,
    userId,
    categoryId,
    type: "EXPENSE",
    amount: new Prisma.Decimal("1500.50"),
    currency: "INR",
    merchant: "Netflix",
    description: null,
    frequency: "MONTHLY",
    nextRunDate,
    startDate,
    endDate: null,
    isActive: true,
    createdAt: startDate,
    updatedAt: startDate,
    category,
    ...overrides,
  }
}

function createInput(
  overrides: Partial<CreateRecurringTransactionInput> = {},
): CreateRecurringTransactionInput {
  return {
    userId,
    categoryId,
    type: "EXPENSE",
    amount: "1500.50",
    currency: "INR",
    merchant: "Netflix",
    frequency: "MONTHLY",
    nextRunDate,
    startDate,
    ...overrides,
  }
}

describe("recurring transaction schemas", () => {
  const validBody = {
    type: "EXPENSE",
    amount: 1500.5,
    currency: "INR",
    frequency: "MONTHLY",
    nextRunDate: "2026-10-01T00:00:00.000Z",
    startDate: "2026-09-01T00:00:00.000Z",
  }

  it("rejects an invalid amount", () => {
    expect(
      createRecurringTransactionSchema.safeParse({ ...validBody, amount: 0 }).success,
    ).toBe(false)
    expect(
      createRecurringTransactionSchema.safeParse({ ...validBody, amount: -10 }).success,
    ).toBe(false)
  })

  it("rejects an invalid frequency", () => {
    expect(
      createRecurringTransactionSchema.safeParse({
        ...validBody,
        frequency: "HOURLY",
      }).success,
    ).toBe(false)
  })

  it("rejects invalid dates", () => {
    expect(
      createRecurringTransactionSchema.safeParse({
        ...validBody,
        nextRunDate: "next month",
      }).success,
    ).toBe(false)
    expect(
      createRecurringTransactionSchema.safeParse({
        ...validBody,
        startDate: "2026-09-01",
      }).success,
    ).toBe(false)
    expect(
      createRecurringTransactionSchema.safeParse({
        ...validBody,
        endDate: "soon",
      }).success,
    ).toBe(false)
  })

  it("accepts an optional isActive query flag", () => {
    expect(
      recurringTransactionQuerySchema.safeParse({ userId, isActive: true }).success,
    ).toBe(true)
    expect(recurringTransactionQuerySchema.safeParse({ userId }).success).toBe(true)
  })
})

describe("RecurringTransactionRepository", () => {
  const prisma = {
    recurringTransaction: {
      create: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
  }
  let repository: RecurringTransactionRepository

  beforeEach(() => {
    vi.clearAllMocks()
    repository = new RecurringTransactionRepository(
      prisma as unknown as ConstructorParameters<
        typeof RecurringTransactionRepository
      >[0],
    )
  })

  it("stores the amount as a Decimal", async () => {
    prisma.recurringTransaction.create.mockResolvedValue(makeRecord())

    await repository.create(createInput({ amount: "1500.50" }))

    const data = prisma.recurringTransaction.create.mock.calls[0]![0].data
    expect(data.amount).toBeInstanceOf(Prisma.Decimal)
    expect(data.amount.toString()).toBe("1500.5")
  })

  it("allows a null category and includes category on read", async () => {
    prisma.recurringTransaction.create.mockResolvedValue(
      makeRecord({ categoryId: null, category: null }),
    )

    await repository.create(createInput({ categoryId: null }))

    const call = prisma.recurringTransaction.create.mock.calls[0]![0]
    expect(call.data.categoryId).toBeNull()
    expect(call.include).toEqual({ category: true })
  })

  it("filters by isActive only when it is provided", async () => {
    prisma.recurringTransaction.findMany.mockResolvedValue([])

    await repository.findMany({ userId })
    await repository.findMany({ userId, isActive: true })
    await repository.findMany({ userId, isActive: false })

    const calls = prisma.recurringTransaction.findMany.mock.calls

    expect(calls[0]![0].where).toEqual({
      userId,
    })
    expect(calls[1]![0].where).toEqual({
      userId,
      isActive: true,
    })
    expect(calls[2]![0].where).toEqual({
      userId,
      isActive: false,
    })
    expect(calls[0]![0].orderBy).toEqual({
      nextRunDate: "asc",
    })
  })

  it("scopes lookups by userId", async () => {
    prisma.recurringTransaction.findFirst.mockResolvedValue(null)

    await repository.findById(otherUserId, recurringId)

    expect(prisma.recurringTransaction.findFirst).toHaveBeenCalledWith({
      where: { id: recurringId, userId: otherUserId },
      include: { category: true },
    })
  })
})

describe("RecurringTransactionService", () => {
  const repository = {
    create: vi.fn(),
    findMany: vi.fn(),
    findById: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  }
  let service: RecurringTransactionService

  beforeEach(() => {
    vi.clearAllMocks()
    service = new RecurringTransactionService(
      repository as unknown as RecurringTransactionRepository,
    )
  })

  it.each(["EXPENSE", "INCOME", "TRANSFER"] as const)(
    "creates a recurring %s",
    async (type) => {
      const record = makeRecord({ type })
      repository.create.mockResolvedValue(record)

      const result = await service.createRecurringTransaction(createInput({ type }))

      expect(repository.create).toHaveBeenCalledWith(createInput({ type }))
      expect(result.type).toBe(type)
    },
  )

  it("lists recurring transactions", async () => {
    repository.findMany.mockResolvedValue([makeRecord()])

    const result = await service.getRecurringTransactions({ userId })

    expect(repository.findMany).toHaveBeenCalledWith({ userId })
    expect(result).toHaveLength(1)
  })

  it("filters active recurring transactions", async () => {
    repository.findMany.mockResolvedValue([makeRecord()])

    await service.getRecurringTransactions({ userId, isActive: true })

    expect(repository.findMany).toHaveBeenCalledWith({ userId, isActive: true })
  })

  it("filters inactive recurring transactions", async () => {
    repository.findMany.mockResolvedValue([makeRecord({ isActive: false })])

    await service.getRecurringTransactions({ userId, isActive: false })

    expect(repository.findMany).toHaveBeenCalledWith({ userId, isActive: false })
  })

  it("gets a recurring transaction by id", async () => {
    repository.findById.mockResolvedValue(makeRecord())

    const result = await service.getRecurringTransactionById(userId, recurringId)

    expect(repository.findById).toHaveBeenCalledWith(userId, recurringId)
    expect(result?.id).toBe(recurringId)
  })

  it("does not return another user's recurring transaction", async () => {
    repository.findById.mockResolvedValue(null)

    await expect(
      service.getRecurringTransactionById(otherUserId, recurringId),
    ).resolves.toBeNull()
    expect(repository.findById).toHaveBeenCalledWith(otherUserId, recurringId)
  })

  it("updates a recurring transaction", async () => {
    const updated = makeRecord({ merchant: "Spotify" })
    repository.findById.mockResolvedValueOnce(makeRecord()).mockResolvedValueOnce(updated)
    repository.update.mockResolvedValue({ count: 1 })

    const result = await service.updateRecurringTransaction(userId, recurringId, {
      merchant: "Spotify",
    })

    expect(repository.update).toHaveBeenCalledWith(userId, recurringId, {
      merchant: "Spotify",
    })
    expect(result?.merchant).toBe("Spotify")
  })

  it("pauses a recurring transaction", async () => {
    repository.findById
      .mockResolvedValueOnce(makeRecord())
      .mockResolvedValueOnce(makeRecord({ isActive: false }))
    repository.update.mockResolvedValue({ count: 1 })

    const result = await service.updateRecurringTransaction(userId, recurringId, {
      isActive: false,
    })

    expect(repository.update).toHaveBeenCalledWith(userId, recurringId, {
      isActive: false,
    })
    expect(result?.isActive).toBe(false)
  })

  it("resumes a recurring transaction", async () => {
    repository.findById
      .mockResolvedValueOnce(makeRecord({ isActive: false }))
      .mockResolvedValueOnce(makeRecord({ isActive: true }))
    repository.update.mockResolvedValue({ count: 1 })

    const result = await service.updateRecurringTransaction(userId, recurringId, {
      isActive: true,
    })

    expect(result?.isActive).toBe(true)
  })

  it("deletes a recurring transaction", async () => {
    repository.findById.mockResolvedValue(makeRecord())
    repository.delete.mockResolvedValue({ count: 1 })

    await expect(
      service.deleteRecurringTransaction(userId, recurringId),
    ).resolves.toBe(true)
    expect(repository.delete).toHaveBeenCalledWith(userId, recurringId)
  })

  it("returns null or false when the recurring transaction is missing", async () => {
    repository.findById.mockResolvedValue(null)

    await expect(
      service.updateRecurringTransaction(userId, recurringId, { merchant: "Spotify" }),
    ).resolves.toBeNull()
    await expect(service.deleteRecurringTransaction(userId, recurringId)).resolves.toBe(
      false,
    )
    expect(repository.update).not.toHaveBeenCalled()
    expect(repository.delete).not.toHaveBeenCalled()
  })

  it("keeps a null category and returns a category when one is set", async () => {
    repository.create
      .mockResolvedValueOnce(makeRecord({ categoryId: null, category: null }))
      .mockResolvedValueOnce(makeRecord())

    const withoutCategory = await service.createRecurringTransaction(
      createInput({ categoryId: null }),
    )
    const withCategory = await service.createRecurringTransaction(createInput())

    expect(withoutCategory.category).toBeNull()
    expect(withCategory.category).toEqual(category)
  })
})
