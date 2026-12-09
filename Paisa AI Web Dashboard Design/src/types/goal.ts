export const GOAL_STATUSES = ["ACTIVE", "COMPLETED", "ARCHIVED"] as const

export type GoalStatus = (typeof GOAL_STATUSES)[number]

export type Goal = {
  id: string
  userId: string
  name: string
  targetAmount: string
  currency: string
  targetDate: string | null
  status: GoalStatus
  contributedAmount: string
  remainingAmount: string
  progressPercentage: number
  createdAt: string
  updatedAt: string
}

export type GoalSummary = {
  totalTargetAmount: string
  totalContributedAmount: string
  completedGoalCount: number
  activeGoalCount: number
}

export type GoalContribution = {
  id: string
  amount: string
  currency: string
  contributionDate: string
  note: string | null
  transactionId: string | null
  createdAt: string
}

export type CreateGoalBody = {
  name: string
  targetAmount: string
  currency: string
  targetDate?: string | null
}

export type UpdateGoalBody = {
  name?: string
  targetAmount?: string
  currency?: string
  targetDate?: string | null
  status?: GoalStatus
}

export type CreateContributionBody = {
  amount: string
  note?: string | null
  contributionDate?: string
}
