import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { financialInsightsPath } from "../api/financial"
import { InsightsView } from "../pages/InsightsPage"
import { pagePath } from "../lib/routes"
import type { FinancialInsight } from "../types/insight"

const insights: FinancialInsight[] = [
  {
    type: "OVER_BUDGET",
    title: "You've exceeded your Food budget.",
    description: "You're ₹480 over your ₹2,000 budget.",
  },
  {
    type: "SAVINGS_RATE",
    title: "You're saving 40% of your income this month.",
    description: "Your income is ₹10,000 and your expenses are ₹6,000.",
  },
  {
    type: "TOTAL_SPENDING",
    title: "You've spent ₹6,000 this month.",
    description: "Your recorded expenses for this month are ₹6,000.",
  },
]

function view(overrides: Partial<Parameters<typeof InsightsView>[0]> = {}) {
  const onRetry = vi.fn()
  render(
    <InsightsView
      insights={insights}
      isLoading={false}
      error={null}
      onRetry={onRetry}
      monthLabel="September 2026"
      {...overrides}
    />,
  )
  return { onRetry }
}

describe("Insights", () => {
  afterEach(() => cleanup())

  it("renders the insights page heading", () => {
    view()
    expect(screen.getByRole("heading", { name: "Your money, at a glance." })).toBeTruthy()
    expect(screen.getByText(/September 2026/)).toBeTruthy()
  })

  it("requests insights without a client user id or month", () => {
    const path = financialInsightsPath()
    expect(path).toBe("/api/financial/insights")
    expect(path.includes("userId")).toBe(false)
    expect(path.includes("month=")).toBe(false)
    expect(path.includes("year=")).toBe(false)
  })

  it("renders returned insights", () => {
    view()
    expect(screen.getByText("You've exceeded your Food budget.")).toBeTruthy()
    expect(screen.getByText("You're ₹480 over your ₹2,000 budget.")).toBeTruthy()
  })

  it("renders every insight", () => {
    view()
    expect(screen.getAllByRole("heading", { level: 2 }).map((node) => node.textContent)).toEqual([
      "Your money, at a glance.",
      "You've exceeded your Food budget.",
      "You're saving 40% of your income this month.",
      "You've spent ₹6,000 this month.",
    ])
  })

  it("renders the empty state without sample insights", () => {
    view({ insights: [] })
    expect(screen.getByText("No insights yet")).toBeTruthy()
    expect(screen.queryByText("You've exceeded your Food budget.")).toBeNull()
  })

  it("renders loading skeletons", () => {
    view({ isLoading: true, insights: [] })
    expect(screen.getByLabelText("Loading insights")).toBeTruthy()
    expect(screen.queryByText("No insights yet")).toBeNull()
  })

  it("renders the error state", () => {
    view({ error: "Couldn’t load your insights.", insights: [] })
    expect(screen.getByText("Couldn’t load your insights.")).toBeTruthy()
  })

  it("retries from the error state", async () => {
    const { onRetry } = view({ error: "Couldn’t load your insights.", insights: [] })
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it("keeps backend order", () => {
    view()
    const titles = screen.getAllByRole("heading", { level: 2 }).map((node) => node.textContent)
    expect(titles.indexOf(insights[0].title)).toBeLessThan(titles.indexOf(insights[1].title))
    expect(titles.indexOf(insights[1].title)).toBeLessThan(titles.indexOf(insights[2].title))
  })

  it("leaves existing navigation paths in place", () => {
    expect(pagePath.insights).toBe("/insights")
    expect(pagePath.transactions).toBe("/transactions")
    expect(pagePath.budgets).toBe("/budgets")
  })
})
