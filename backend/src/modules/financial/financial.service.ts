import { Prisma } from "../../generated/prisma/client.js"
import type { PrismaClient } from "../../generated/prisma/client.js"

export class FinancialService {
  constructor(private readonly prisma: PrismaClient) {}

  async getMonthlySummary(userId: string, year: number, month: number) {
    const startDate = new Date(Date.UTC(year, month - 1, 1))

    const endDate = new Date(Date.UTC(year, month, 1))

    const transactions = await this.prisma.transaction.findMany({
      where: {
        userId,

        transactionDate: {
          gte: startDate,
          lt: endDate,
        },

        type: {
          in: ["INCOME", "EXPENSE", "TRANSFER"],
        },
      },

      select: {
        type: true,
        amount: true,
      },
    })

    let income = new Prisma.Decimal(0)
    let expenses = new Prisma.Decimal(0)
    let transfers = new Prisma.Decimal(0)

    for (const transaction of transactions) {
      if (transaction.type === "INCOME") {
        income = income.add(transaction.amount)
      }

      if (transaction.type === "EXPENSE") {
        expenses = expenses.add(transaction.amount)
      }

      if (transaction.type === "TRANSFER") {
        transfers = transfers.add(transaction.amount)
      }
    }

    const netSavings = income.sub(expenses)

    return {
      year,
      month,

      income,
      expenses,
      transfers,
      netSavings,
    }
  }

  async getCategorySummary(userId: string, year: number, month: number) {
    const startDate = new Date(Date.UTC(year, month - 1, 1))

    const endDate = new Date(Date.UTC(year, month, 1))

    const transactions = await this.prisma.transaction.findMany({
      where: {
        userId,

        type: "EXPENSE",

        transactionDate: {
          gte: startDate,
          lt: endDate,
        },
      },

      include: {
        category: true,
      },
    })

    const categoryMap = new Map<
      string,
      {
        categoryId: string | null
        categoryName: string
        icon: string | null
        amount: Prisma.Decimal
      }
    >()

    for (const transaction of transactions) {
      const categoryId = transaction.category?.id ?? null

      const key = categoryId ?? "uncategorized"

      const existing = categoryMap.get(key)

      if (existing) {
        existing.amount = existing.amount.add(transaction.amount)
      } else {
        categoryMap.set(key, {
          categoryId,
          categoryName: transaction.category?.name ?? "Other",
          icon: transaction.category?.icon ?? null,
          amount: transaction.amount,
        })
      }
    }

    return Array.from(categoryMap.values())
  }

  async getMerchantSummary(userId: string, year: number, month: number) {
    const startDate = new Date(Date.UTC(year, month - 1, 1))

    const endDate = new Date(Date.UTC(year, month, 1))

    const transactions = await this.prisma.transaction.findMany({
      where: {
        userId,

        type: "EXPENSE",

        merchant: {
          not: null,
        },

        transactionDate: {
          gte: startDate,
          lt: endDate,
        },
      },

      select: {
        merchant: true,
        amount: true,
      },
    })

    const merchantMap = new Map<
      string,
      {
        merchant: string
        amount: Prisma.Decimal
        transactionCount: number
      }
    >()

    for (const transaction of transactions) {
      if (!transaction.merchant) {
        continue
      }

      const existing = merchantMap.get(transaction.merchant)

      if (existing) {
        existing.amount = existing.amount.add(transaction.amount)

        existing.transactionCount += 1
      } else {
        merchantMap.set(transaction.merchant, {
          merchant: transaction.merchant,
          amount: transaction.amount,
          transactionCount: 1,
        })
      }
    }

    return Array.from(merchantMap.values())
  }

  async getRecentTransactions(userId: string, limit = 10) {
    return this.prisma.transaction.findMany({
      where: {
        userId,
      },

      include: {
        category: true,
      },

      orderBy: {
        transactionDate: "desc",
      },

      take: limit,
    })
  }
}
