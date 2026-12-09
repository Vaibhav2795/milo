import { act, cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { subscribeAsk } from "../lib/askMilo"
import { refreshFinancialData } from "../lib/refreshData"
import { MonthGlance } from "./MonthGlance"

const getDashboardOverview = vi.fn()
vi.mock("../api/dashboard", () => ({ getDashboardOverview: (...args: unknown[]) => getDashboardOverview(...args) }))

const overview = (expenses: string, percentage: number) => ({
  month: { income: "0", expenses, transfers: "0", savings: "0" },
  budgets: [{ category: "Food", budget: "8000", spent: "0", percentage, isOverBudget: percentage >= 100 }],
  recentTransactions: [],
})

describe("Month glance", () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it("shows the month's spending, flags a budget that's over, and asks for the month on tap", async () => {
    getDashboardOverview.mockResolvedValue(overview("10979.50", 112))
    const asked = vi.fn()
    const unsubscribe = subscribeAsk(asked)
    render(<MonthGlance />)

    const button = await screen.findByRole("button", { name: /₹10,980 spent in .*, Food over budget/ })
    await userEvent.click(button)
    expect(asked).toHaveBeenCalledWith("How's my month going?")
    unsubscribe()
  })

  it("stays hidden with nothing spent, and updates when something saves", async () => {
    getDashboardOverview.mockResolvedValueOnce(overview("0", 0)).mockResolvedValueOnce(overview("450", 10))
    render(<MonthGlance />)
    await act(async () => {})
    expect(screen.queryByRole("button")).toBeNull()

    act(() => refreshFinancialData())
    expect(await screen.findByRole("button", { name: /₹450 spent/ })).toBeTruthy()
  })
})
