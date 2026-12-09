import { apiGet, apiSend } from "../lib/apiClient"
import type {
  CreateRecurringBody,
  RecurringFilter,
  RecurringListResponse,
  RecurringResponse,
  UpdateRecurringBody,
} from "../types/recurring"

function filterQuery(isActive?: boolean): string {
  if (isActive === undefined) return ""
  return `?${new URLSearchParams({ isActive: String(isActive) }).toString()}`
}

export function listRecurringTransactions(
  filter: RecurringFilter,
  signal?: AbortSignal,
): Promise<RecurringListResponse> {
  const isActive = filter === "active" ? true : filter === "paused" ? false : undefined
  return apiGet(`/api/recurring-transactions${filterQuery(isActive)}`, signal)
}

export function createRecurringTransaction(body: CreateRecurringBody): Promise<RecurringResponse> {
  return apiSend<RecurringResponse>("/api/recurring-transactions", "POST", body) as Promise<RecurringResponse>
}

export function updateRecurringTransaction(id: string, body: UpdateRecurringBody): Promise<RecurringResponse> {
  return apiSend<RecurringResponse>(`/api/recurring-transactions/${id}`, "PATCH", body) as Promise<RecurringResponse>
}

export function deleteRecurringTransaction(id: string): Promise<null> {
  return apiSend<null>(`/api/recurring-transactions/${id}`, "DELETE")
}
