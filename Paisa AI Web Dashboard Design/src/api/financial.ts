import { apiGet } from "../lib/apiClient"
import type { FinancialInsightsResponse } from "../types/insight"
import type { FinancialSummary } from "../types/transaction"

export function financialInsightsPath(): string {
  return "/api/financial/insights"
}

export function getFinancialSummary(
  year: number,
  month: number,
  signal?: AbortSignal,
): Promise<{ data: FinancialSummary }> {
  const params = new URLSearchParams({
    year: String(year),
    month: String(month),
  })
  return apiGet(`/api/financial/summary?${params.toString()}`, signal)
}

export function getFinancialInsights(signal?: AbortSignal): Promise<FinancialInsightsResponse> {
  return apiGet(financialInsightsPath(), signal)
}
