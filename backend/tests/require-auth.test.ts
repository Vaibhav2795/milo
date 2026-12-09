import { beforeEach, describe, expect, it, vi } from "vitest"

const userA = "ac76ac05-412e-423f-8c9e-362df136c86e"
const userB = "b8e1c2d3-4f56-4789-a012-3456789abcde"

const { transactionService, financialService, sessionService } = vi.hoisted(() => ({
  transactionService: {
    createTransaction: vi.fn(),
    getTransactions: vi.fn(),
    getTransactionById: vi.fn(),
    updateTransaction: vi.fn(),
    deleteTransaction: vi.fn(),
  },
  financialService: {
    getMonthlySummary: vi.fn(),
    getCategorySummary: vi.fn(),
    getMerchantSummary: vi.fn(),
  },
  sessionService: {
    resolveAuthenticatedUser: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  transactionService,
  financialService,
  sessionService,
  userService: {},
  goalService: {},
  goalContributionService: {},
  categoryService: {},
  budgetService: {},
  insightsService: {},
  preferencesService: {},
  telegramUpdateRepository: {},
  chatMessageRepository: {},
}))

vi.mock("../src/modules/telegram/telegram.webhook.js", () => ({
  telegramWebhook: vi.fn(async (_request: unknown, reply: { status: (code: number) => { send: (body: unknown) => unknown } }) =>
    reply.status(200).send({ ok: true }),
  ),
  createTelegramWebhook: vi.fn(),
}))

vi.mock("../src/db/prisma.js", () => ({
  prisma: {},
}))

describe("requireAuth", () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>

  async function buildTestApp() {
    const { buildApp } = await import("../src/app.js")
    const instance = buildApp()
    await instance.ready()
    return instance
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    sessionService.resolveAuthenticatedUser.mockImplementation(async (token: string) => {
      if (token === "user-a-session") {
        return { id: userA, email: "a@example.com" }
      }

      return null
    })
    financialService.getMonthlySummary.mockResolvedValue({ income: "0", expense: "0" })
    transactionService.getTransactionById.mockImplementation(async (userId: string) => {
      if (userId === userA) {
        return { id: "tx-a", userId: userA }
      }

      return null
    })
    transactionService.createTransaction.mockImplementation(async (input: { userId: string }) => ({
      id: "tx-new",
      userId: input.userId,
    }))
    app = await buildTestApp()
  })

  it("returns the same generic 401 for missing, invalid, expired, and revoked sessions", async () => {
    const missing = await app.inject({ method: "GET", url: "/api/financial/summary" })
    const invalid = await app.inject({
      method: "GET",
      url: "/api/financial/summary",
      cookies: { milo_session: "not-a-session" },
    })

    expect(missing.statusCode).toBe(401)
    expect(invalid.statusCode).toBe(401)
    expect(missing.json()).toEqual({ message: "Authentication required" })
    expect(invalid.json()).toEqual(missing.json())
    expect(missing.body).not.toContain("expired")
    expect(missing.body).not.toContain("revoked")
    expect(financialService.getMonthlySummary).not.toHaveBeenCalled()
  })

  it("uses the authenticated user when the client supplies another user id", async () => {
    const summary = await app.inject({
      method: "GET",
      url: `/api/financial/summary?userId=${userB}`,
      cookies: { milo_session: "user-a-session" },
    })

    const created = await app.inject({
      method: "POST",
      url: `/api/transactions?userId=${userB}`,
      cookies: { milo_session: "user-a-session" },
      payload: {
        userId: userB,
        type: "EXPENSE",
        amount: 50,
        source: "MANUAL",
      },
    })

    const foreign = await app.inject({
      method: "GET",
      url: `/api/transactions/49c543cb-4ab0-402f-9b2e-14068b5ec7db?userId=${userB}`,
      cookies: { milo_session: "user-a-session" },
    })

    expect(summary.statusCode).toBe(200)
    expect(financialService.getMonthlySummary).toHaveBeenCalledWith(
      userA,
      expect.any(Number),
      expect.any(Number),
    )
    expect(created.statusCode).toBe(201)
    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ userId: userA }),
    )
    expect(created.json().data.userId).toBe(userA)
    expect(foreign.statusCode).toBe(200)
    expect(transactionService.getTransactionById).toHaveBeenCalledWith(
      userA,
      "49c543cb-4ab0-402f-9b2e-14068b5ec7db",
    )
    expect(summary.body).not.toContain("passwordHash")
    expect(summary.body).not.toContain("tokenHash")
    expect(summary.body).not.toContain(userB)
  })

  it("leaves health, registration, and the telegram webhook outside browser auth", async () => {
    const health = await app.inject({ method: "GET", url: "/health" })
    const register = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { email: "not-an-email", password: "short" },
    })
    const webhook = await app.inject({
      method: "POST",
      url: "/api/webhooks/telegram",
      payload: {},
    })

    expect(health.statusCode).toBe(200)
    expect(register.statusCode).toBe(400)
    expect(webhook.statusCode).toBe(200)
    expect(sessionService.resolveAuthenticatedUser).not.toHaveBeenCalled()
  })
})
