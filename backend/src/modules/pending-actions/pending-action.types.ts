export type DisambiguationPayload = {
  operation: "UPDATE_TRANSACTION" | "DELETE_TRANSACTION"
  changes: {
    amount?: string | null
    merchant?: string | null
    categoryId?: string | null
    type?: "EXPENSE" | "INCOME" | "TRANSFER" | null
    description?: string | null
    transactionDate?: string | null
  }
  candidateIds: string[]
  candidateDates: string[]
}

export type GoalPendingOperation =
  | "GET_GOAL"
  | "UPDATE_GOAL"
  | "DELETE_GOAL"
  | "GET_GOAL_PROGRESS"
  | "GET_GOAL_CONTRIBUTIONS"

export type GoalDisambiguationPayload = {
  operation: GoalPendingOperation
  candidateIds: string[]
  changes?: {
    name?: string
    targetAmount?: string
    currency?: string
    targetDate?: string | null
    status?: "ACTIVE" | "COMPLETED" | "ARCHIVED"
  }
}

export type GoalContributionDisambiguationPayload = {
  candidateIds: string[]
  amount: string
  note: string | null
}

export type GoalContributionDeletePayload = {
  goalId: string
  candidateIds: string[]
}

export type GoalCreatePayload = {
  goalName: string
  missingField: "targetAmount"
  currency: string
  targetDate: string | null
}

export type GoalPendingType =
  | "GOAL_DISAMBIGUATION"
  | "GOAL_CONTRIBUTION_DISAMBIGUATION"
  | "GOAL_CONTRIBUTION_DELETE_DISAMBIGUATION"
  | "GOAL_CREATE"

export type PendingActionRecord = {
  id: string
  userId: string
  source: string
  chatId: string
  type: "TRANSACTION_DISAMBIGUATION"
  payload: DisambiguationPayload
  createdAt: Date
  expiresAt: Date
}
