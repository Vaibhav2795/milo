import { Prisma } from "../../generated/prisma/client.js"
import type { PrismaClient } from "../../generated/prisma/client.js"

import type {
  CreateRecurringTransactionInput,
  GetRecurringTransactionsInput,
  UpdateRecurringTransactionInput,
} from "./recurring-transaction.types.js"

export class RecurringTransactionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateRecurringTransactionInput) {
    return this.prisma.recurringTransaction.create({
      data: {
        userId: input.userId,
        categoryId: input.categoryId ?? null,
        type: input.type,
        amount: new Prisma.Decimal(input.amount),
        currency: input.currency ?? "INR",
        merchant: input.merchant ?? null,
        description: input.description ?? null,
        frequency: input.frequency,
        nextRunDate: input.nextRunDate,
        startDate: input.startDate,
        endDate: input.endDate ?? null,
        isActive: input.isActive ?? true,
      },
      include: {
        category: true,
      },
    })
  }

  async findMany(input: GetRecurringTransactionsInput) {
    return this.prisma.recurringTransaction.findMany({
      where: {
        userId: input.userId,
        ...(input.isActive !== undefined && {
          isActive: input.isActive,
        }),
      },
      include: {
        category: true,
      },
      orderBy: {
        nextRunDate: "asc",
      },
    })
  }

  async findById(userId: string, recurringTransactionId: string) {
    return this.prisma.recurringTransaction.findFirst({
      where: {
        id: recurringTransactionId,
        userId,
      },
      include: {
        category: true,
      },
    })
  }

  async update(
    userId: string,
    recurringTransactionId: string,
    input: UpdateRecurringTransactionInput,
  ) {
    return this.prisma.recurringTransaction.updateMany({
      where: {
        id: recurringTransactionId,
        userId,
      },
      data: {
        ...(input.categoryId !== undefined && {
          categoryId: input.categoryId,
        }),
        ...(input.type !== undefined && {
          type: input.type,
        }),
        ...(input.amount !== undefined && {
          amount: new Prisma.Decimal(input.amount),
        }),
        ...(input.currency !== undefined && {
          currency: input.currency,
        }),
        ...(input.merchant !== undefined && {
          merchant: input.merchant,
        }),
        ...(input.description !== undefined && {
          description: input.description,
        }),
        ...(input.frequency !== undefined && {
          frequency: input.frequency,
        }),
        ...(input.nextRunDate !== undefined && {
          nextRunDate: input.nextRunDate,
        }),
        ...(input.startDate !== undefined && {
          startDate: input.startDate,
        }),
        ...(input.endDate !== undefined && {
          endDate: input.endDate,
        }),
        ...(input.isActive !== undefined && {
          isActive: input.isActive,
        }),
      },
    })
  }

  async delete(userId: string, recurringTransactionId: string) {
    return this.prisma.recurringTransaction.deleteMany({
      where: {
        id: recurringTransactionId,
        userId,
      },
    })
  }
}
