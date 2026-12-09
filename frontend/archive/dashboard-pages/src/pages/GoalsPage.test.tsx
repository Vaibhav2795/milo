import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { pagePath } from "../lib/routes"
import type { Goal, GoalSummary } from "../types/goal"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"

const listGoals = vi.fn()
const getGoalsSummary = vi.fn()
const getGoal = vi.fn()
const createGoal = vi.fn()
const updateGoal = vi.fn()
const deleteGoal = vi.fn()
const listContributions = vi.fn()
const addContribution = vi.fn()

vi.mock("../api/goals", () => ({
  listGoals: (...args: unknown[]) => listGoals(...args),
  getGoalsSummary: (...args: unknown[]) => getGoalsSummary(...args),
  getGoal: (...args: unknown[]) => getGoal(...args),
  createGoal: (...args: unknown[]) => createGoal(...args),
  updateGoal: (...args: unknown[]) => updateGoal(...args),
  deleteGoal: (...args: unknown[]) => deleteGoal(...args),
  listContributions: (...args: unknown[]) => listContributions(...args),
  addContribution: (...args: unknown[]) => addContribution(...args),
}))

function goal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    userId,
    name: "Bike",
    targetAmount: "200000.00",
    currency: "INR",
    targetDate: "2026-12-30T00:00:00.000Z",
    status: "ACTIVE",
    contributedAmount: "25000.00",
    remainingAmount: "175000.00",
    progressPercentage: 12.5,
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
    ...overrides,
  }
}

const summary: GoalSummary = {
  totalTargetAmount: "200000.00",
  totalContributedAmount: "25000.00",
  completedGoalCount: 1,
  activeGoalCount: 2,
}

async function renderPage() {
  const { default: GoalsPage } = await import("./GoalsPage")
  render(<GoalsPage />)
}

describe("Goals", () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  beforeEach(() => {
    listGoals.mockResolvedValue({ data: [goal()] })
    getGoalsSummary.mockResolvedValue({ data: summary })
    listContributions.mockResolvedValue({ data: [] })
    getGoal.mockResolvedValue({ data: goal({ contributedAmount: "35000.00", remainingAmount: "165000.00", progressPercentage: 17.5 }) })
    createGoal.mockResolvedValue({ data: goal({ name: "Laptop" }) })
    updateGoal.mockResolvedValue({ data: goal({ name: "Scooter" }) })
    deleteGoal.mockResolvedValue(null)
    addContribution.mockResolvedValue({ data: { id: "c1", amount: "10000.00" } })
  })

  it("loads goals and the summary for the current user", async () => {
    await renderPage()
    expect(await screen.findByText("Bike")).toBeTruthy()
    expect(listGoals).toHaveBeenCalledWith(expect.any(AbortSignal))
    expect(getGoalsSummary).toHaveBeenCalledWith(expect.any(AbortSignal))
    expect(screen.getByText("1 / 3")).toBeTruthy()
    expect(screen.getByText("12.50% saved")).toBeTruthy()
    expect(screen.getByRole("progressbar", { name: "Bike progress" }).firstElementChild?.getAttribute("style")).toContain("translateX(-87.5%)")
    expect(screen.getByText(/1,75,000 remaining/)).toBeTruthy()
    expect(screen.queryByText(/Europe Trip|\/mo|delay hoga/)).toBeNull()
  })

  it("shows an empty state without sample goals", async () => {
    listGoals.mockResolvedValue({ data: [] })
    getGoalsSummary.mockResolvedValue({
      data: { totalTargetAmount: "0.00", totalContributedAmount: "0.00", completedGoalCount: 0, activeGoalCount: 0 },
    })
    await renderPage()
    expect(await screen.findByText("Create your first goal")).toBeTruthy()
    expect(screen.queryByText("Bike")).toBeNull()
  })

  it("shows loading skeletons before data arrives", async () => {
    listGoals.mockReturnValue(new Promise(() => undefined))
    getGoalsSummary.mockReturnValue(new Promise(() => undefined))
    await renderPage()
    expect(screen.getByLabelText("Loading goals")).toBeTruthy()
    expect(screen.queryByText("Bike")).toBeNull()
  })

  it("shows an error and retries", async () => {
    listGoals.mockRejectedValue(new Error("boom"))
    await renderPage()
    expect(await screen.findByText("Couldn’t load your goals.")).toBeTruthy()
    listGoals.mockResolvedValue({ data: [goal()] })
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(await screen.findByText("Bike")).toBeTruthy()
  })

  it("creates a goal", async () => {
    await renderPage()
    await screen.findByText("Bike")
    await userEvent.click(screen.getByRole("button", { name: "New Goal" }))
    await userEvent.type(screen.getByPlaceholderText("e.g. Europe Trip, New Car"), "Laptop")
    await userEvent.type(screen.getByPlaceholderText("100000"), "80000")
    await userEvent.click(screen.getByRole("button", { name: "Save Goal" }))
    await waitFor(() => expect(createGoal).toHaveBeenCalledWith(expect.objectContaining({
      name: "Laptop",
      targetAmount: "80000",
      currency: "INR",
    })))
  })

  it("updates and deletes a goal", async () => {
    await renderPage()
    await userEvent.click(await screen.findByRole("button", { name: "Edit Bike" }))
    const name = screen.getByPlaceholderText("e.g. Europe Trip, New Car")
    await userEvent.clear(name)
    await userEvent.type(name, "Scooter")
    await userEvent.click(screen.getByRole("button", { name: "Update Goal" }))
    await waitFor(() => expect(updateGoal).toHaveBeenCalledWith(goal().id, expect.objectContaining({ name: "Scooter" })))

    await userEvent.click(await screen.findByRole("button", { name: "Edit Bike" }))
    await userEvent.click(screen.getByRole("button", { name: "Delete goal" }))
    await userEvent.click(screen.getByRole("button", { name: "Delete" }))
    await waitFor(() => expect(deleteGoal).toHaveBeenCalledWith(goal().id))
  })

  it("caps the bar at the backend percentage for a funded goal", async () => {
    listGoals.mockResolvedValue({
      data: [goal({ name: "Funded", progressPercentage: 100, remainingAmount: "0.00", contributedAmount: "250000.00" })],
    })
    await renderPage()
    expect(await screen.findByText("100.00% saved")).toBeTruthy()
    expect(screen.getByRole("progressbar").firstElementChild?.getAttribute("style")).toContain("translateX(0%)")
  })

  it("loads contributions and refreshes progress after adding one", async () => {
    listContributions.mockResolvedValue({
      data: [{ id: "c1", amount: "25000.00", currency: "INR", contributionDate: "2026-09-01T00:00:00.000Z", note: "September savings", transactionId: null, createdAt: "2026-09-01T00:00:00.000Z" }],
    })
    await renderPage()
    await userEvent.click(await screen.findByRole("button", { name: "Edit Bike" }))
    expect(await screen.findByText("September savings")).toBeTruthy()
    await userEvent.type(screen.getByLabelText("Contribution amount"), "10000")
    await userEvent.click(screen.getByRole("button", { name: "Add contribution" }))
    await waitFor(() => expect(addContribution).toHaveBeenCalled())
    expect(await screen.findByText(/17\.50%/)).toBeTruthy()
  })

  it("shows a friendly contribution error", async () => {
    addContribution.mockRejectedValue(new Error("raw database failure"))
    await renderPage()
    await userEvent.click(await screen.findByRole("button", { name: "Edit Bike" }))
    await userEvent.type(await screen.findByLabelText("Contribution amount"), "10000")
    await userEvent.click(screen.getByRole("button", { name: "Add contribution" }))
    expect(await screen.findByText("Couldn’t add this contribution.")).toBeTruthy()
    expect(screen.queryByText("raw database failure")).toBeNull()
  })

  it("leaves the other screens’ routes in place", () => {
    expect(pagePath.overview).toBe("/")
    expect(pagePath.transactions).toBe("/transactions")
    expect(pagePath.budgets).toBe("/budgets")
    expect(pagePath.insights).toBe("/insights")
    expect(pagePath.goals).toBe("/goals")
  })
})
