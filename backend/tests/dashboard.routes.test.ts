import { beforeEach, describe, expect, it, vi } from "vitest"

import { withSessionCookie } from "./with-session.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"

const { dashboardService } = vi.hoisted(() => ({
  dashboardService: {
    getOverview: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  dashboardService,
  transactionService: {},
  financialService: {},
  budgetService: {},
  goalService: {},
  goalContributionService: {},
  userService: {},
  categoryService: {},
  telegramUpdateRepository: {},
  sessionService: {
    resolveAuthenticatedUser: async (token: string) =>
      token === "test-session"
        ? { id: "ac76ac05-412e-423f-8c9e-362df136c86e", email: "user@example.com" }
        : null,
  },
  chatMessageRepository: {},
}))

vi.mock("../src/modules/telegram/telegram.webhook.js", () => ({
  telegramWebhook: vi.fn(
    async (
      _request: unknown,
      reply: { status: (code: number) => { send: (body: unknown) => unknown } },
    ) => reply.status(200).send({ ok: true }),
  ),
  createTelegramWebhook: vi.fn(),
}))

vi.mock("../src/db/prisma.js", () => ({
  prisma: {},
}))

describe("GET /api/dashboard/overview", () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>

  async function buildTestApp() {
    const { buildApp } = await import("../src/app.js")
    const instance = buildApp()
    await instance.ready()
    return withSessionCookie(instance)
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    app = await buildTestApp()
  })

  it("returns the dashboard overview", async () => {
    dashboardService.getOverview.mockResolvedValue({
      month: {
        income: "100000",
        expenses: "5000",
        transfers: "20000",
        savings: "95000",
      },
      budgets: [
        {
          category: "Food",
          budget: "10000",
          spent: "4200",
          percentage: 42,
          isOverBudget: false,
        },
      ],
      recentTransactions: [
        {
          id: "49c543cb-4ab0-402f-9b2e-14068b5ec7db",
          merchant: "Swiggy",
          amount: "450",
          type: "EXPENSE",
          category: "Food",
          transactionDate: "2026-09-15T10:00:00.000Z",
        },
      ],
    })

    const response = await app.inject({
      method: "GET",
      url: `/api/dashboard/overview?userId=${userId}`,
    })

    expect(response.statusCode).toBe(200)
    expect(dashboardService.getOverview).toHaveBeenCalledWith(userId)
    expect(response.json()).toEqual({
      month: {
        income: "100000",
        expenses: "5000",
        transfers: "20000",
        savings: "95000",
      },
      budgets: [
        {
          category: "Food",
          budget: "10000",
          spent: "4200",
          percentage: 42,
          isOverBudget: false,
        },
      ],
      recentTransactions: [
        {
          id: "49c543cb-4ab0-402f-9b2e-14068b5ec7db",
          merchant: "Swiggy",
          amount: "450",
          type: "EXPENSE",
          category: "Food",
          transactionDate: "2026-09-15T10:00:00.000Z",
        },
      ],
    })
  })

  it("ignores a spoofed userId and uses the authenticated user", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/dashboard/overview?userId=not-a-uuid",
    })

    expect(response.statusCode).toBe(200)
    expect(dashboardService.getOverview).toHaveBeenCalledWith(userId)
  })
})
