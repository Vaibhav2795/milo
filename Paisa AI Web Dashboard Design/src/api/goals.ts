import { apiGet, apiSend } from "../lib/apiClient"
import type {
  CreateContributionBody,
  CreateGoalBody,
  Goal,
  GoalContribution,
  GoalSummary,
  UpdateGoalBody,
} from "../types/goal"

export function listGoals(signal?: AbortSignal): Promise<{ data: Goal[] }> {
  return apiGet("/api/goals", signal)
}

export function getGoal(goalId: string, signal?: AbortSignal): Promise<{ data: Goal }> {
  return apiGet(`/api/goals/${goalId}`, signal)
}

export function getGoalsSummary(signal?: AbortSignal): Promise<{ data: GoalSummary }> {
  return apiGet("/api/goals/summary", signal)
}

export function createGoal(body: CreateGoalBody): Promise<{ data: Goal }> {
  return apiSend("/api/goals", "POST", body) as Promise<{ data: Goal }>
}

export function updateGoal(goalId: string, body: UpdateGoalBody): Promise<{ data: Goal }> {
  return apiSend(`/api/goals/${goalId}`, "PATCH", body) as Promise<{ data: Goal }>
}

export function deleteGoal(goalId: string): Promise<null> {
  return apiSend(`/api/goals/${goalId}`, "DELETE") as Promise<null>
}

export function listContributions(goalId: string, signal?: AbortSignal): Promise<{ data: GoalContribution[] }> {
  return apiGet(`/api/goals/${goalId}/contributions`, signal)
}

export function addContribution(goalId: string, body: CreateContributionBody): Promise<{ data: GoalContribution }> {
  return apiSend(`/api/goals/${goalId}/contributions`, "POST", body) as Promise<{ data: GoalContribution }>
}
