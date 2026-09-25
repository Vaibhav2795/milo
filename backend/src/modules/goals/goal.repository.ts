import { Prisma } from "../../generated/prisma/client.js"
import type { PrismaClient } from "../../generated/prisma/client.js"

import type { GoalQueryInput, NormalizedCreateGoal, NormalizedUpdateGoal } from "./goal.types.js"

export class GoalRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: NormalizedCreateGoal) {
    return this.prisma.goal.create({
      data: {
        userId: input.userId,
        name: input.name,
        targetAmount: new Prisma.Decimal(input.targetAmount),
        currency: input.currency,
        targetDate: input.targetDate,
        status: input.status,
      },
    })
  }

  async findMany(input: GoalQueryInput) {
    return this.prisma.goal.findMany({
      where: {
        userId: input.userId,
        ...(input.status && { status: input.status }),
      },
      orderBy: [
        { targetDate: { sort: "asc", nulls: "last" } },
        { createdAt: "asc" },
      ],
    })
  }

  async findById(userId: string, goalId: string) {
    return this.prisma.goal.findFirst({
      where: {
        id: goalId,
        userId,
      },
    })
  }

  async update(userId: string, goalId: string, input: NormalizedUpdateGoal) {
    await this.prisma.goal.updateMany({
      where: {
        id: goalId,
        userId,
      },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.targetAmount !== undefined && {
          targetAmount: new Prisma.Decimal(input.targetAmount),
        }),
        ...(input.currency !== undefined && { currency: input.currency }),
        ...(input.targetDate !== undefined && { targetDate: input.targetDate }),
        ...(input.status !== undefined && { status: input.status }),
      },
    })

    return this.findById(userId, goalId)
  }

  async delete(userId: string, goalId: string) {
    return this.prisma.goal.deleteMany({
      where: {
        id: goalId,
        userId,
      },
    })
  }
}
