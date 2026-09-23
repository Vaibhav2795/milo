import { beforeEach, describe, expect, it, vi } from "vitest"

import { TransactionService } from "../src/modules/transactions/transaction.service.js"
import { createTransactionSchema } from "../src/modules/transactions/transaction.schemas.js"
import type { TransactionRepository } from "../src/modules/transactions/transaction.repository.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"

function makeTransaction(overrides: Record<string, unknown> = {}) {
  return {
    id: "49c543cb-4ab0-402f-9b2e-14068b5ec7db",
    userId,
    categoryId: null,
    type: "EXPENSE",
    amount: { toString: () => "450" },
    currency: "INR",
    merchant: "Swiggy",
    description: null,
    transactionDate: new Date("2026-09-15T10:00:00.000Z"),
    source: "MANUAL",
    sourceMessageId: null,
    rawInput: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    category: null,
    ...overrides,
  }
}

describe("TransactionService", () => {
  let repository: {
    create: ReturnType<typeof vi.fn>
    findMany: ReturnType<typeof vi.fn>
    findById: ReturnType<typeof vi.fn>
    update: ReturnType<typeof vi.fn>
    delete: ReturnType<typeof vi.fn>
  }
  let service: TransactionService

  beforeEach(() => {
    repository = {
      create: vi.fn(),
      findMany: vi.fn(),
      findById: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    }

    service = new TransactionService(
      repository as unknown as TransactionRepository,
    )
  })

  it("creates an expense", async () => {
    const created = makeTransaction({ type: "EXPENSE", merchant: "Swiggy" })
    repository.create.mockResolvedValue(created)

    const result = await service.createTransaction({
      userId,
      type: "EXPENSE",
      amount: 450,
      merchant: "Swiggy",
      source: "MANUAL",
    })

    expect(repository.create).toHaveBeenCalledWith({
      userId,
      type: "EXPENSE",
      amount: 450,
      merchant: "Swiggy",
      source: "MANUAL",
    })
    expect(result.type).toBe("EXPENSE")
    expect(result.merchant).toBe("Swiggy")
  })

  it("creates an income", async () => {
    const created = makeTransaction({
      type: "INCOME",
      merchant: "Salary",
      amount: { toString: () => "210000" },
    })
    repository.create.mockResolvedValue(created)

    const result = await service.createTransaction({
      userId,
      type: "INCOME",
      amount: 210000,
      merchant: "Salary",
      source: "MANUAL",
    })

    expect(result.type).toBe("INCOME")
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: "INCOME", amount: 210000 }),
    )
  })

  it("creates a transfer", async () => {
    const created = makeTransaction({
      type: "TRANSFER",
      merchant: "Mom",
      amount: { toString: () => "10000" },
    })
    repository.create.mockResolvedValue(created)

    const result = await service.createTransaction({
      userId,
      type: "TRANSFER",
      amount: 10000,
      merchant: "Mom",
      source: "MANUAL",
    })

    expect(result.type).toBe("TRANSFER")
  })

  it("gets a transaction by id", async () => {
    const existing = makeTransaction()
    repository.findById.mockResolvedValue(existing)

    const result = await service.getTransactionById(userId, existing.id)

    expect(repository.findById).toHaveBeenCalledWith(userId, existing.id)
    expect(result).toEqual(existing)
  })

  it("updates a transaction", async () => {
    const existing = makeTransaction()
    const updated = makeTransaction({ merchant: "Zomato" })

    repository.findById
      .mockResolvedValueOnce(existing)
      .mockResolvedValueOnce(updated)
    repository.update.mockResolvedValue({ count: 1 })

    const result = await service.updateTransaction(userId, existing.id, {
      merchant: "Zomato",
    })

    expect(repository.update).toHaveBeenCalledWith(userId, existing.id, {
      merchant: "Zomato",
    })
    expect(result?.merchant).toBe("Zomato")
  })

  it("returns null when updating a missing transaction", async () => {
    repository.findById.mockResolvedValue(null)

    const result = await service.updateTransaction(userId, "missing-id", {
      merchant: "Zomato",
    })

    expect(result).toBeNull()
    expect(repository.update).not.toHaveBeenCalled()
  })

  it("deletes a transaction", async () => {
    const existing = makeTransaction()
    repository.findById.mockResolvedValue(existing)
    repository.delete.mockResolvedValue({ count: 1 })

    const result = await service.deleteTransaction(userId, existing.id)

    expect(repository.delete).toHaveBeenCalledWith(userId, existing.id)
    expect(result).toBe(true)
  })

  it("returns false when deleting a missing transaction", async () => {
    repository.findById.mockResolvedValue(null)

    const result = await service.deleteTransaction(userId, "missing-id")

    expect(result).toBe(false)
    expect(repository.delete).not.toHaveBeenCalled()
  })

  it("lists transactions", async () => {
    const transactions = [makeTransaction()]
    repository.findMany.mockResolvedValue({ transactions, total: 1 })

    const result = await service.getTransactions({
      userId,
      page: 1,
      limit: 20,
    })

    expect(result.transactions).toHaveLength(1)
    expect(result.total).toBe(1)
  })

  it("passes pagination to the repository", async () => {
    repository.findMany.mockResolvedValue({ transactions: [], total: 0 })

    await service.getTransactions({
      userId,
      page: 2,
      limit: 10,
    })

    expect(repository.findMany).toHaveBeenCalledWith({
      userId,
      page: 2,
      limit: 10,
    })
  })

  it("passes type filtering to the repository", async () => {
    repository.findMany.mockResolvedValue({ transactions: [], total: 0 })

    await service.getTransactions({
      userId,
      page: 1,
      limit: 20,
      type: "EXPENSE",
    })

    expect(repository.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ type: "EXPENSE" }),
    )
  })

  it("passes date filtering to the repository", async () => {
    repository.findMany.mockResolvedValue({ transactions: [], total: 0 })

    const from = new Date("2026-09-01T00:00:00.000Z")
    const to = new Date("2026-09-30T23:59:59.999Z")

    await service.getTransactions({
      userId,
      page: 1,
      limit: 20,
      from,
      to,
    })

    expect(repository.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ from, to }),
    )
  })
})

describe("createTransactionSchema amount validation", () => {
  it("rejects zero amount", () => {
    const parsed = createTransactionSchema.safeParse({
      type: "EXPENSE",
      amount: 0,
      source: "MANUAL",
    })

    expect(parsed.success).toBe(false)
  })

  it("rejects negative amount", () => {
    const parsed = createTransactionSchema.safeParse({
      type: "EXPENSE",
      amount: -100,
      source: "MANUAL",
    })

    expect(parsed.success).toBe(false)
  })

  it("accepts a positive amount", () => {
    const parsed = createTransactionSchema.safeParse({
      type: "EXPENSE",
      amount: 450,
      source: "MANUAL",
      merchant: "Swiggy",
    })

    expect(parsed.success).toBe(true)
  })
})
