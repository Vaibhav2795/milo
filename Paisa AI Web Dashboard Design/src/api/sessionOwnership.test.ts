import { afterEach, describe, expect, it, vi } from "vitest"
import { createBudget, listBudgets } from "./budgets"
import { getDashboardOverview } from "./dashboard"
import { getFinancialInsights, getFinancialSummary } from "./financial"
import { addContribution, listGoals } from "./goals"
import { getPreferences, updatePreferences } from "./preferences"
import { listRecurringTransactions } from "./recurring"
import { createTransaction, listTransactions } from "./transactions"

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

describe("session ownership", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("does not send a client userId on authenticated feature requests", async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse({ data: [], meta: { page: 1, limit: 20, total: 0 } })))
    vi.stubGlobal("fetch", fetchMock)

    await listTransactions({ page: 1, limit: 20 })
    await createTransaction({
      type: "EXPENSE",
      amount: "500.00",
      currency: "INR",
      merchant: "Swiggy",
      categoryId: null,
      description: null,
      transactionDate: "2026-09-01T00:00:00.000Z",
      source: "WEB",
      sourceMessageId: null,
      rawInput: null,
    })
    await getFinancialSummary(2026, 9)
    await getFinancialInsights()
    await getDashboardOverview()
    await listBudgets()
    await createBudget({ categoryId: "food", amount: "2000.00", currency: "INR", period: "MONTHLY", startDate: "2026-09-01", endDate: "2026-09-30" })
    await listGoals()
    await addContribution("goal-123", { amount: "100.00", note: null })
    await listRecurringTransactions("active")
    await getPreferences()
    await updatePreferences({ currency: "INR" })

    const calls = fetchMock.mock.calls as [string, RequestInit][]
    expect(calls.map(([url]) => url)).toEqual([
      "/api/transactions?page=1&limit=20",
      "/api/transactions",
      "/api/financial/summary?year=2026&month=9",
      "/api/financial/insights",
      "/api/dashboard/overview",
      "/api/budgets",
      "/api/budgets",
      "/api/goals",
      "/api/goals/goal-123/contributions",
      "/api/recurring-transactions?isActive=true",
      "/api/users/preferences",
      "/api/users/preferences",
    ])

    for (const [url, init] of calls) {
      expect(url).not.toContain("userId")
      expect(init.credentials).toBe("include")
      expect(JSON.stringify(init.headers)).not.toMatch(/userId|authorization|x-user/i)
      if (typeof init.body === "string") expect(init.body).not.toContain("userId")
    }
  })

  it("surfaces a 401 instead of treating it as empty data", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ message: "Authentication required" }, 401)),
    )

    await expect(listGoals()).rejects.toMatchObject({
      name: "ApiError",
      status: 401,
      message: "Authentication required",
    })
  })
})
