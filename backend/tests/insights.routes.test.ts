import { beforeEach, describe, expect, it, vi } from "vitest"

import { withSessionCookie } from "./with-session.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"

const { insightsService } = vi.hoisted(() => ({
  insightsService: {
    getInsights: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  insightsService,
  financialService: {
    getMonthlySummary: vi.fn(),
    getCategorySummary: vi.fn(),
    getMerchantSummary: vi.fn(),
  },
  transactionService: {},
  budgetService: {},
  goalService: {},
  goalContributionService: {},
  dashboardService: {},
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

describe("GET /api/financial/insights", () => {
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

  it("returns insights for the user", async () => {
    insightsService.getInsights.mockResolvedValue([
      {
        type: "TOTAL_SPENDING",
        title: "You've spent ₹12,511 this month.",
        description: "Your recorded expenses for this month are ₹12,511.",
      },
    ])

    const response = await app.inject({
      method: "GET",
      url: `/api/financial/insights?userId=${userId}`,
    })

    expect(response.statusCode).toBe(200)
    expect(insightsService.getInsights).toHaveBeenCalledWith(userId)
    expect(response.json().data[0].type).toBe("TOTAL_SPENDING")
  })

  it("ignores a spoofed userId and uses the authenticated user", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/financial/insights?userId=not-a-uuid",
    })

    expect(response.statusCode).toBe(200)
    expect(insightsService.getInsights).toHaveBeenCalledWith(userId)
  })
})
