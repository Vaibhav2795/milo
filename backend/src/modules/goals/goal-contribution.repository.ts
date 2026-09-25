import { Prisma } from "../../generated/prisma/client.js"
import type { PrismaClient } from "../../generated/prisma/client.js"

import type { NormalizedGoalContribution } from "./goal-contribution.types.js"

export class GoalContributionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: NormalizedGoalContribution) {
    return this.prisma.goalContribution.create({
      data: {
        userId: input.userId,
        goalId: input.goalId,
        amount: new Prisma.Decimal(input.amount),
        currency: input.currency,
        contributionDate: input.contributionDate,
        note: input.note,
        transactionId: input.transactionId,
      },
    })
  }

  async findById(userId: string, contributionId: string) {
    return this.prisma.goalContribution.findFirst({
      where: {
        id: contributionId,
        userId,
      },
    })
  }

  async findManyByGoal(userId: string, goalId: string) {
    return this.prisma.goalContribution.findMany({
      where: {
        userId,
        goalId,
      },
      orderBy: [{ contributionDate: "desc" }, { createdAt: "desc" }],
    })
  }

  async sumByGoal(userId: string, goalId: string) {
    const result = await this.prisma.goalContribution.aggregate({
      where: { userId, goalId },
      _sum: { amount: true },
    })

    return result._sum.amount ?? new Prisma.Decimal(0)
  }

  async sumByGoals(userId: string, goalIds: string[]) {
    if (goalIds.length === 0) {
      return new Map<string, Prisma.Decimal>()
    }

    const rows = await this.prisma.goalContribution.groupBy({
      by: ["goalId"],
      where: {
        userId,
        goalId: { in: goalIds },
      },
      _sum: { amount: true },
    })

    return new Map(
      rows.map((row) => [row.goalId, row._sum.amount ?? new Prisma.Decimal(0)]),
    )
  }

  async delete(userId: string, contributionId: string) {
    return this.prisma.goalContribution.deleteMany({
      where: {
        id: contributionId,
        userId,
      },
    })
  }
}
