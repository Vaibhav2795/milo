import { beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "../src/generated/prisma/client.js"

import { TransactionRepository } from "../src/modules/transactions/transaction.repository.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b7e1c2d3-4f5a-6789-abcd-ef0123456789"
const recurringId = "d4e5f6a7-b8c9-4012-8ef0-123456789abc"
const occurrence = new Date("2026-10-01T00:00:00.000Z")

describe("TransactionRepository recurring link", () => {
  const prisma = {
    transaction: {
      create: vi.fn(),
      findFirst: vi.fn(),
    },
  }
  let repository: TransactionRepository

  beforeEach(() => {
    vi.clearAllMocks()
    prisma.transaction.create.mockResolvedValue({ id: "tx-1" })
    repository = new TransactionRepository(
      prisma as unknown as ConstructorParameters<typeof TransactionRepository>[0],
    )
  })

  const manualInput = {
    userId,
    type: "EXPENSE" as const,
    amount: "450",
    source: "MANUAL" as const,
  }

  it("creates a manual transaction without recurring fields", async () => {
    await repository.create(manualInput)

    const data = prisma.transaction.create.mock.calls[0]![0].data
    expect(data.userId).toBe(userId)
    expect(data.recurringTransactionId).toBeNull()
    expect(data.recurringOccurrenceDate).toBeNull()
    expect(data.amount).toBeInstanceOf(Prisma.Decimal)
  })

  it("stores a recurring schedule id without an occurrence date", async () => {
    await repository.create({
      ...manualInput,
      recurringTransactionId: recurringId,
    })

    expect(prisma.transaction.create.mock.calls[0]![0].data.recurringTransactionId).toBe(
      recurringId,
    )
    expect(prisma.transaction.create.mock.calls[0]![0].data.recurringOccurrenceDate).toBeNull()
  })

  it("stores an occurrence date without a schedule id", async () => {
    await repository.create({
      ...manualInput,
      recurringOccurrenceDate: occurrence,
    })

    expect(prisma.transaction.create.mock.calls[0]![0].data.recurringOccurrenceDate).toEqual(
      occurrence,
    )
    expect(prisma.transaction.create.mock.calls[0]![0].data.recurringTransactionId).toBeNull()
  })

  it("stores a recurring schedule id and occurrence date", async () => {
    await repository.create({
      ...manualInput,
      recurringTransactionId: recurringId,
      recurringOccurrenceDate: occurrence,
    })

    const data = prisma.transaction.create.mock.calls[0]![0].data
    expect(data.recurringTransactionId).toBe(recurringId)
    expect(data.recurringOccurrenceDate).toEqual(occurrence)
  })

  it("lets a unique occurrence violation surface", async () => {
    const error = Object.assign(new Error("Unique constraint failed"), { code: "P2002" })
    prisma.transaction.create.mockRejectedValue(error)

    await expect(
      repository.create({
        ...manualInput,
        recurringTransactionId: recurringId,
        recurringOccurrenceDate: occurrence,
      }),
    ).rejects.toBe(error)
  })

  it("keeps lookups scoped to the user", async () => {
    prisma.transaction.findFirst.mockResolvedValue(null)

    await repository.findById(otherUserId, "tx-1")

    expect(prisma.transaction.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "tx-1", userId: otherUserId },
      }),
    )
  })
})
