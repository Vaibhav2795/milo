import { beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "../src/generated/prisma/client.js"
import type { PrismaClient } from "../src/generated/prisma/client.js"

import { TransactionRepository } from "../src/modules/transactions/transaction.repository.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const categoryId = "c1a2b3c4-d5e6-4789-a012-3456789abcde"
const startDate = new Date("2026-09-01T00:00:00.000Z")
const endDate = new Date("2026-09-30T23:59:59.999Z")

describe("TransactionRepository.sumExpensesInRange", () => {
  let aggregate: ReturnType<typeof vi.fn>
  let repository: TransactionRepository

  beforeEach(() => {
    aggregate = vi.fn().mockResolvedValue({
      _sum: { amount: new Prisma.Decimal(4200) },
    })
    repository = new TransactionRepository({
      transaction: { aggregate },
    } as unknown as PrismaClient)
  })

  it("sums only EXPENSE transactions inside the budget dates", async () => {
    const spent = await repository.sumExpensesInRange({
      userId,
      categoryId,
      startDate,
      endDate,
    })

    expect(aggregate).toHaveBeenCalledWith({
      where: {
        userId,
        categoryId,
        type: "EXPENSE",
        transactionDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      _sum: { amount: true },
    })
    expect(spent.toString()).toBe("4200")
  })

  it("returns zero when there are no matching expenses", async () => {
    aggregate.mockResolvedValue({ _sum: { amount: null } })

    const spent = await repository.sumExpensesInRange({
      userId,
      categoryId,
      startDate,
      endDate,
    })

    expect(spent.toString()).toBe("0")
  })
})
