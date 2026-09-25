import { Prisma } from "../../generated/prisma/client.js"

import type { GoalContributionService } from "./goal-contribution.service.js"
import type { GoalRepository } from "./goal.repository.js"
import type { CreateGoalInput, GoalQueryInput, UpdateGoalInput } from "./goal.types.js"
import { normalizeCreateGoal, normalizeUpdateGoal } from "./goal.validation.js"

export interface GoalDashboardSummary {
  totalTargetAmount: string
  totalContributedAmount: string
  completedGoalCount: number
  activeGoalCount: number
}

export class GoalService {
  constructor(
    private readonly goalRepository: GoalRepository,
    private readonly goalContributionService?: GoalContributionService,
  ) {}

  async createGoal(input: CreateGoalInput) {
    return this.goalRepository.create(normalizeCreateGoal(input))
  }

  async getGoals(input: GoalQueryInput) {
    return this.goalRepository.findMany(input)
  }

  async getGoalById(userId: string, goalId: string) {
    return this.goalRepository.findById(userId, goalId)
  }

  async getGoalsWithProgress(input: GoalQueryInput) {
    const goals = await this.goalRepository.findMany(input)
    const progress = await this.contributions().progressForGoals(input.userId, goals)

    return goals.map((goal) => ({
      ...goal,
      ...progressFields(progress.get(goal.id)),
    }))
  }

  async getGoalsSummary(userId: string): Promise<GoalDashboardSummary> {
    const goals = await this.goalRepository.findMany({ userId })
    const active = goals.filter((goal) => goal.status === "ACTIVE")
    const progress = await this.contributions().progressForGoals(userId, active)
    let target = new Prisma.Decimal(0)
    let contributed = new Prisma.Decimal(0)

    for (const goal of active) {
      target = target.add(goal.targetAmount)
      contributed = contributed.add(progress.get(goal.id)?.contributedAmount ?? "0")
    }

    return {
      totalTargetAmount: target.toFixed(2),
      totalContributedAmount: contributed.toFixed(2),
      completedGoalCount: goals.filter((goal) => goal.status === "COMPLETED").length,
      activeGoalCount: active.length,
    }
  }

  async getGoalWithProgress(userId: string, goalId: string) {
    const goal = await this.goalRepository.findById(userId, goalId)

    if (!goal) {
      return null
    }

    const progress = await this.contributions().getGoalProgress(userId, goalId)

    return {
      ...goal,
      ...progressFields(progress),
    }
  }

  private contributions() {
    if (!this.goalContributionService) {
      throw new Error("Goal contributions are not configured")
    }

    return this.goalContributionService
  }

  async updateGoal(userId: string, goalId: string, input: UpdateGoalInput) {
    const existing = await this.goalRepository.findById(userId, goalId)

    if (!existing) {
      return null
    }

    return this.goalRepository.update(userId, goalId, normalizeUpdateGoal(input))
  }

  async deleteGoal(userId: string, goalId: string) {
    const existing = await this.goalRepository.findById(userId, goalId)

    if (!existing) {
      return false
    }

    await this.goalRepository.delete(userId, goalId)

    return true
  }
}

function progressFields(
  progress:
    | {
        contributedAmount: string
        remainingAmount: string
        progressPercentage: number
      }
    | null
    | undefined,
) {
  return {
    contributedAmount: progress?.contributedAmount ?? "0.00",
    remainingAmount: progress?.remainingAmount ?? "0.00",
    progressPercentage: progress?.progressPercentage ?? 0,
  }
}
