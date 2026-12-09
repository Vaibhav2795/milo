import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "../lib/apiClient"
import type { UsageReport } from "../types/usage"
import AdminPage from "./AdminPage"
import { YourPlan } from "../components/settings/YourPlan"

const api = vi.hoisted(() => ({
  getUsage: vi.fn(),
  getAiUsageReport: vi.fn(),
  findUsers: vi.fn(),
  setUserPlan: vi.fn(),
}))
vi.mock("../api/usage", () => api)

const report: UsageReport = {
  days: 7,
  from: "2026-12-02T00:00:00.000Z",
  to: "2026-12-08T10:00:00.000Z",
  usdToInr: 88,
  totals: { calls: 120, costUsd: 0.05, inputTokens: 200_000, outputTokens: 30_000, users: 3, unpricedCalls: 4 },
  byDay: [
    { day: "2026-12-07", calls: 20, costUsd: 0.01 },
    { day: "2026-12-08", calls: 100, costUsd: 0.04 },
  ],
  byFeature: [
    { feature: "CHAT", calls: 100, costUsd: 0.03 },
    { feature: "PHOTO", calls: 20, costUsd: 0.02 },
  ],
  byModel: [
    { provider: "isoquant", model: "glm-5.3-flash", calls: 100, inputTokens: 150_000, outputTokens: 20_000, costUsd: 0.03, priced: true },
    { provider: "sarvam", model: "saaras:v4", calls: 4, inputTokens: 0, outputTokens: 0, costUsd: 0, priced: false },
  ],
  topUsers: [{ userId: "u1", email: "heavy@example.com", plan: "FREE", calls: 90, costUsd: 0.04 }],
  planning: { limits: { ai: 10, photo: 2 }, costPerAiUse: 0.0003, costPerPhoto: 0.001, freeUserMaxPerMonth: 0.15, activeUserPerMonth: 0.07 },
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("Admin: AI spend", () => {
  it("shows spend in rupees and dollars, the pricing numbers, and unpriced models", async () => {
    api.getAiUsageReport.mockResolvedValue(report)
    render(<AdminPage />)
    expect(within(await screen.findByText("Spent in 7 days").then((label) => label.parentElement!)).getByText("₹4.40")).toBeTruthy()
    expect(screen.getByText("$0.05")).toBeTruthy()
    expect(screen.getByText("up to ₹13.20")).toBeTruthy()
    expect(screen.getByText(/4 calls used a model with no price.*saaras:v4/)).toBeTruthy()
    expect(screen.getByRole("img", { name: /Spend per day, 2 days, ₹4.40 in all/ })).toBeTruthy()
    expect(api.getAiUsageReport).toHaveBeenCalledWith(30, expect.anything())

    await userEvent.click(screen.getByRole("radio", { name: "7 days" }))
    expect(api.getAiUsageReport).toHaveBeenLastCalledWith(7, expect.anything())
  })

  it("moves someone to Pro from the top users", async () => {
    api.getAiUsageReport.mockResolvedValue(report)
    api.setUserPlan.mockResolvedValue("PRO")
    render(<AdminPage />)
    await userEvent.click(await screen.findByRole("button", { name: "Move heavy@example.com to Pro" }))
    expect(api.setUserPlan).toHaveBeenCalledWith("u1", "PRO")
    expect(await screen.findByRole("button", { name: "Move heavy@example.com to Free" })).toBeTruthy()
  })

  it("finds people by email", async () => {
    api.getAiUsageReport.mockResolvedValue(report)
    api.findUsers.mockResolvedValue([{ id: "u2", email: "new@example.com", plan: "FREE", createdAt: "2026-12-01T00:00:00.000Z" }])
    render(<AdminPage />)
    await userEvent.type(screen.getByRole("textbox", { name: "Find by email" }), "new{Enter}")
    expect(api.findUsers).toHaveBeenCalledWith("new")
    expect(await screen.findByText("new@example.com")).toBeTruthy()
  })

  it("says the page is for admins when the server hides it", async () => {
    api.getAiUsageReport.mockRejectedValue(new ApiError("Not found", 404))
    render(<AdminPage />)
    expect(await screen.findByText("This page is for admins.")).toBeTruthy()
  })
})

describe("Your plan", () => {
  it("shows what's left today on the free plan, and the admin link to admins", async () => {
    api.getUsage.mockResolvedValue({ plan: "FREE", day: "2026-12-08", ai: { used: 3, limit: 10 }, photo: { used: 2, limit: 2 }, isAdmin: true })
    render(<YourPlan />, { wrapper: MemoryRouter })
    expect(await screen.findByText("7 of 10 left")).toBeTruthy()
    expect(screen.getByText("None left today")).toBeTruthy()
    expect(within(screen.getByRole("meter", { name: "AI messages and voice notes" })).getByText("", { selector: ".plan-meter-fill" })).toBeTruthy()
    expect(screen.getByRole("link", { name: "AI spend and plans" })).toBeTruthy()
  })

  it("has no limits on Pro", async () => {
    api.getUsage.mockResolvedValue({ plan: "PRO", day: "2026-12-08", ai: { used: 30, limit: null }, photo: { used: 9, limit: null }, isAdmin: false })
    render(<YourPlan />, { wrapper: MemoryRouter })
    expect(await screen.findByText(/No daily limits/)).toBeTruthy()
    expect(screen.queryByRole("link", { name: "AI spend and plans" })).toBeNull()
  })
})
