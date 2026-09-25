import type { GoalStatus } from "../../generated/prisma/client.js"

export interface CreateGoalContributionInput {
  userId: string
  goalId: string
  amount: string | number
  currency?: string
  contributionDate?: Date | null
  note?: string | null
  transactionId?: string | null
}

export interface GoalContributionResult {
  id: string
  goalId: string
  userId: string
  amount: string
  currency: string
  contributionDate: Date
  note: string | null
  transactionId: string | null
  createdAt: Date
  updatedAt: Date
}

export interface GoalProgress {
  goalId: string
  targetAmount: string
  contributedAmount: string
  remainingAmount: string
  progressPercentage: number
  currency: string
  targetDate: Date | null
  status: GoalStatus
}

export interface NormalizedGoalContribution {
  userId: string
  goalId: string
  amount: string
  currency: string
  contributionDate: Date
  note: string | null
  transactionId: string | null
}
