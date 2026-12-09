import { apiGet, apiSend } from "../lib/apiClient"
import type { Plan, PlanUser, UsageReport, UsageStatus } from "../types/usage"

export async function getUsage(signal?: AbortSignal): Promise<UsageStatus> {
  return (await apiGet<{ data: UsageStatus }>("/api/usage", signal)).data
}

export async function getAiUsageReport(days: number, signal?: AbortSignal): Promise<UsageReport> {
  return (await apiGet<{ data: UsageReport }>(`/api/admin/ai-usage?days=${days}`, signal)).data
}

export async function findUsers(query: string, signal?: AbortSignal): Promise<PlanUser[]> {
  return (await apiGet<{ data: PlanUser[] }>(`/api/admin/users?query=${encodeURIComponent(query)}`, signal)).data
}

export async function setUserPlan(id: string, plan: Plan): Promise<Plan> {
  return (await apiSend<{ data: { plan: Plan } }>(`/api/admin/users/${id}/plan`, "PATCH", { plan }))!.data.plan
}
