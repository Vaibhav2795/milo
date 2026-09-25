import type { GoalStatus } from "../../generated/prisma/client.js"

export interface CreateGoalInput {
  userId: string
  name: string
  targetAmount: string | number
  currency?: string
  targetDate?: Date | null
  status?: GoalStatus
}

export interface UpdateGoalInput {
  name?: string
  targetAmount?: string | number
  currency?: string
  targetDate?: Date | null
  status?: GoalStatus
}

export interface GoalQueryInput {
  userId: string
  status?: GoalStatus
}

export interface NormalizedCreateGoal {
  userId: string
  name: string
  targetAmount: string
  currency: string
  targetDate: Date | null
  status: GoalStatus
}

export interface NormalizedUpdateGoal {
  name?: string
  targetAmount?: string
  currency?: string
  targetDate?: Date | null
  status?: GoalStatus
}
