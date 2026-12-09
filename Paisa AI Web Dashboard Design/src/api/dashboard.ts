import { apiGet } from "../lib/apiClient"
import type { DashboardOverview } from "../types/dashboard"

export function getDashboardOverview(signal?: AbortSignal): Promise<DashboardOverview> {
  return apiGet<DashboardOverview>("/api/dashboard/overview", signal)
}
