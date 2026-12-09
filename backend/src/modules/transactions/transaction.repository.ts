import { Prisma } from "../../generated/prisma/client.js"
import type { PrismaClient } from "../../generated/prisma/client.js"

import type { NormalizedTransactionQuery } from "./transaction-query.types.js"
import type {
  CreateTransactionInput,
  GetTransactionsInput,
  UpdateTransactionInput,
} from "./transaction.types.js"

function orderByFor(sortBy: NormalizedTransactionQuery["sortBy"]) {
  switch (sortBy) {
    case "DATE_ASC":
      return [{ transactionDate: "asc" as const }, { createdAt: "asc" as const }]
    case "AMOUNT_DESC":
      return [{ amount: "desc" as const }, { transactionDate: "desc" as const }]
    case "AMOUNT_ASC":
      return [{ amount: "asc" as const }, { transactionDate: "asc" as const }]
    case "DATE_DESC":
      return [{ transactionDate: "desc" as const }, { createdAt: "desc" as const }]
  }
}

export class TransactionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateTransactionInput) {
    return this.prisma.transaction.create({
      data: {
        userId: input.userId,

        categoryId: input.categoryId ?? null,

        type: input.type,

        amount: new Prisma.Decimal(input.amount),

        currency: input.currency ?? "INR",

        merchant: input.merchant ?? null,

        description: input.description ?? null,

        transactionDate: input.transactionDate ?? new Date(),

        source: input.source,

        sourceMessageId: input.sourceMessageId ?? null,

        rawInput: input.rawInput ?? null,

        recurringTransactionId: input.recurringTransactionId ?? null,

        recurringOccurrenceDate: input.recurringOccurrenceDate ?? null,
      },

      include: {
        category: true,
      },
    })
  }

  async findTelegramByReference(userId: string, reference: string) {
    return this.prisma.transaction.findMany({
      where: {
        userId,
        // Chat-sourced only: a bank SMS can arrive via Telegram or the web chat.
        source: { in: ["TELEGRAM", "WEB"] },
        rawInput: {
          contains: reference,
        },
      },
      include: {
        category: true,
      },
      take: 20,
    })
  }

  async findByIds(userId: string, transactionIds: string[]) {
    if (transactionIds.length === 0) return []
    return this.prisma.transaction.findMany({
      where: { userId, id: { in: transactionIds } },
      include: { category: true },
    })
  }

  async findById(userId: string, transactionId: string) {
    return this.prisma.transaction.findFirst({
      where: {
        id: transactionId,
        userId,
      },

      include: {
        category: true,
      },
    })
  }

  async findMany(input: GetTransactionsInput) {
    const { userId, page, limit, type, categoryId, from, to } = input

    const where = {
      userId,

      ...(type && {
        type,
      }),

      ...(categoryId && {
        categoryId,
      }),

      ...(from || to
        ? {
            transactionDate: {
              ...(from && {
                gte: from,
              }),

              ...(to && {
                lte: to,
              }),
            },
          }
        : {}),
    }

    const [transactions, total] = await this.prisma.$transaction([
      this.prisma.transaction.findMany({
        where,

        include: {
          category: true,
        },

        orderBy: {
          transactionDate: "desc",
        },

        skip: (page - 1) * limit,

        take: limit,
      }),

      this.prisma.transaction.count({
        where,
      }),
    ])

    return {
      transactions,
      total,
    }
  }

  async findManyByQuery(input: NormalizedTransactionQuery) {
    const where = {
      userId: input.userId,

      ...(input.merchant && {
        merchant: {
          equals: input.merchant,
          mode: "insensitive" as const,
        },
      }),

      ...(input.categoryId && {
        categoryId: input.categoryId,
      }),

      ...(input.type && {
        type: input.type,
      }),

      ...(input.dateFrom || input.dateTo
        ? {
            transactionDate: {
              ...(input.dateFrom && {
                gte: input.dateFrom,
              }),

              ...(input.dateTo && {
                lte: input.dateTo,
              }),
            },
          }
        : {}),

      ...(input.minAmount !== undefined || input.maxAmount !== undefined
        ? {
            amount: {
              ...(input.minAmount !== undefined && {
                gte: new Prisma.Decimal(input.minAmount),
              }),

              ...(input.maxAmount !== undefined && {
                lte: new Prisma.Decimal(input.maxAmount),
              }),
            },
          }
        : {}),
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.transaction.findMany({
        where,

        include: {
          category: true,
        },

        orderBy: orderByFor(input.sortBy),

        skip: input.offset,

        take: input.limit,
      }),

      this.prisma.transaction.count({
        where,
      }),
    ])

    return {
      items,
      total,
    }
  }

  async update(
    userId: string,
    transactionId: string,
    input: UpdateTransactionInput,
  ) {
    return this.prisma.transaction.updateMany({
      where: {
        id: transactionId,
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

        ...(input.transactionDate !== undefined && {
          transactionDate: input.transactionDate,
        }),
      },
    })
  }

  async sumExpensesInRange(input: {
    userId: string
    categoryId: string
    startDate: Date
    endDate: Date
  }) {
    const result = await this.prisma.transaction.aggregate({
      where: {
        userId: input.userId,
        categoryId: input.categoryId,
        type: "EXPENSE",
        transactionDate: {
          gte: input.startDate,
          lte: input.endDate,
        },
      },
      _sum: {
        amount: true,
      },
    })

    return result._sum.amount ?? new Prisma.Decimal(0)
  }

  async delete(userId: string, transactionId: string) {
    return this.prisma.transaction.deleteMany({
      where: {
        id: transactionId,
        userId,
      },
    })
  }
}
