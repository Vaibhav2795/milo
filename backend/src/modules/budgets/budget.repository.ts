import { Prisma } from "../../generated/prisma/client.js"
import type { PrismaClient } from "../../generated/prisma/client.js"

import { BudgetConflictError } from "./budget.errors.js"
import type { CreateBudgetInput, UpdateBudgetInput } from "./budget.types.js"

const budgetInclude = {
  category: {
    select: {
      id: true,
      name: true,
    },
  },
} as const

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  )
}

export class BudgetRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateBudgetInput) {
    try {
      return await this.prisma.budget.create({
        data: {
          userId: input.userId,
          categoryId: input.categoryId,
          amount: new Prisma.Decimal(input.amount),
          currency: input.currency ?? "INR",
          period: input.period,
          startDate: input.startDate,
          endDate: input.endDate,
        },
        include: budgetInclude,
      })
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new BudgetConflictError()
      }

      throw error
    }
  }

  async findManyByUser(userId: string) {
    return this.prisma.budget.findMany({
      where: { userId },
      include: budgetInclude,
      orderBy: { startDate: "desc" },
    })
  }

  async findById(userId: string, budgetId: string) {
    return this.prisma.budget.findFirst({
      where: {
        id: budgetId,
        userId,
      },
      include: budgetInclude,
    })
  }

  async update(userId: string, budgetId: string, input: UpdateBudgetInput) {
    try {
      await this.prisma.budget.updateMany({
        where: {
          id: budgetId,
          userId,
        },
        data: {
          ...(input.categoryId !== undefined && {
            categoryId: input.categoryId,
          }),
          ...(input.amount !== undefined && {
            amount: new Prisma.Decimal(input.amount),
          }),
          ...(input.currency !== undefined && {
            currency: input.currency,
          }),
          ...(input.period !== undefined && {
            period: input.period,
          }),
          ...(input.startDate !== undefined && {
            startDate: input.startDate,
          }),
          ...(input.endDate !== undefined && {
            endDate: input.endDate,
          }),
        },
      })
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new BudgetConflictError()
      }

      throw error
    }

    return this.findById(userId, budgetId)
  }

  async delete(userId: string, budgetId: string) {
    const result = await this.prisma.budget.deleteMany({
      where: {
        id: budgetId,
        userId,
      },
    })

    return result.count > 0
  }
}
