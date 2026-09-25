import { Prisma } from "../../generated/prisma/client.js"

import type { GoalContributionRepository } from "./goal-contribution.repository.js"
import type {
  CreateGoalContributionInput,
  GoalProgress,
} from "./goal-contribution.types.js"
import { normalizeCreateContribution } from "./goal-contribution.validation.js"
import type { GoalRepository } from "./goal.repository.js"

export class GoalContributionService {
  constructor(
    private readonly contributionRepository: GoalContributionRepository,
    private readonly goalRepository: GoalRepository,
  ) {}

  async createContribution(input: CreateGoalContributionInput) {
    const goal = await this.goalRepository.findById(input.userId, input.goalId)

    if (!goal) {
      return null
    }

    return this.contributionRepository.create(normalizeCreateContribution(input))
  }

  async listContributions(userId: string, goalId: string) {
    const goal = await this.goalRepository.findById(userId, goalId)

    if (!goal) {
      return null
    }

    return this.contributionRepository.findManyByGoal(userId, goalId)
  }

  async getContribution(userId: string, goalId: string, contributionId: string) {
    const contribution = await this.contributionRepository.findById(userId, contributionId)

    if (!contribution || contribution.goalId !== goalId) {
      return null
    }

    return contribution
  }

  async deleteContribution(userId: string, goalId: string, contributionId: string) {
    const contribution = await this.getContribution(userId, goalId, contributionId)

    if (!contribution) {
      return false
    }

    await this.contributionRepository.delete(userId, contributionId)

    return true
  }

  async getGoalProgress(userId: string, goalId: string): Promise<GoalProgress | null> {
    const goal = await this.goalRepository.findById(userId, goalId)

    if (!goal) {
      return null
    }

    const contributed = await this.contributionRepository.sumByGoal(userId, goalId)

    return goalProgress(goal, contributed)
  }

  async progressForGoals(
    userId: string,
    goals: Array<{
      id: string
      targetAmount: Prisma.Decimal
      currency: string
      targetDate: Date | null
      status: GoalProgress["status"]
    }>,
  ) {
    const totals = await this.contributionRepository.sumByGoals(
      userId,
      goals.map((goal) => goal.id),
    )

    return new Map(
      goals.map((goal) => [
        goal.id,
        goalProgress(goal, totals.get(goal.id) ?? new Prisma.Decimal(0)),
      ]),
    )
  }
}

export function goalProgress(
  goal: {
    id: string
    targetAmount: Prisma.Decimal
    currency: string
    targetDate: Date | null
    status: GoalProgress["status"]
  },
  contributed: Prisma.Decimal,
): GoalProgress {
  const target = new Prisma.Decimal(goal.targetAmount)
  const remaining = Prisma.Decimal.max(target.sub(contributed), 0)
  const percentage = target.lte(0)
    ? new Prisma.Decimal(0)
    : Prisma.Decimal.min(contributed.div(target).mul(100), 100)

  return {
    goalId: goal.id,
    targetAmount: target.toFixed(2),
    contributedAmount: contributed.toFixed(2),
    remainingAmount: remaining.toFixed(2),
    progressPercentage: percentage.toNumber(),
    currency: goal.currency,
    targetDate: goal.targetDate,
    status: goal.status,
  }
}
