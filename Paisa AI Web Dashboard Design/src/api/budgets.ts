import { apiGet, apiSend } from "../lib/apiClient"
import type { BudgetListResponse, BudgetResponse, CreateBudgetBody, UpdateBudgetBody } from "../types/budget"

export function listBudgets(signal?: AbortSignal): Promise<BudgetListResponse> {
  return apiGet("/api/budgets", signal)
}

export function getBudget(id: string, signal?: AbortSignal): Promise<BudgetResponse> {
  return apiGet(`/api/budgets/${id}`, signal)
}

export function createBudget(body: CreateBudgetBody): Promise<BudgetResponse> {
  return apiSend<BudgetResponse>("/api/budgets", "POST", body) as Promise<BudgetResponse>
}

export function updateBudget(id: string, body: UpdateBudgetBody): Promise<BudgetResponse> {
  return apiSend<BudgetResponse>(`/api/budgets/${id}`, "PATCH", body) as Promise<BudgetResponse>
}

export function deleteBudget(id: string): Promise<null> {
  return apiSend<null>(`/api/budgets/${id}`, "DELETE")
}
