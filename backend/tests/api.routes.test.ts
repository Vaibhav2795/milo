import { beforeEach, describe, expect, it, vi } from "vitest"

import { withSessionCookie } from "./with-session.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const transactionId = "49c543cb-4ab0-402f-9b2e-14068b5ec7db"

const { transactionService, financialService } = vi.hoisted(() => ({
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
}))

vi.mock("../src/modules/index.js", () => ({
  transactionService,
  financialService,
  userService: {},
  goalService: {},
  goalContributionService: {},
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
  telegramWebhook: vi.fn(async (_request: unknown, reply: { status: (code: number) => { send: (body: unknown) => unknown } }) =>
    reply.status(200).send({ ok: true }),
  ),
  createTelegramWebhook: vi.fn(),
}))

vi.mock("../src/db/prisma.js", () => ({
  prisma: {},
}))

describe("API routes", () => {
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

  it("POST /api/transactions creates a transaction", async () => {
    transactionService.createTransaction.mockResolvedValue({
      id: transactionId,
      userId,
      type: "EXPENSE",
      amount: "450",
      merchant: "Swiggy",
    })

    const response = await app.inject({
      method: "POST",
      url: `/api/transactions?userId=${userId}`,
      payload: {
        type: "EXPENSE",
        amount: 450,
        source: "MANUAL",
        merchant: "Swiggy",
      },
    })

    expect(response.statusCode).toBe(201)
    expect(response.json().data.merchant).toBe("Swiggy")
    expect(transactionService.createTransaction).toHaveBeenCalled()
  })

  it("GET /api/transactions lists transactions", async () => {
    transactionService.getTransactions.mockResolvedValue({
      transactions: [{ id: transactionId, type: "EXPENSE" }],
      total: 1,
    })

    const response = await app.inject({
      method: "GET",
      url: `/api/transactions?userId=${userId}&page=1&limit=20`,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      data: [{ id: transactionId, type: "EXPENSE" }],
      meta: { page: 1, limit: 20, total: 1 },
    })
  })

  it("GET /api/transactions/:id returns a transaction", async () => {
    transactionService.getTransactionById.mockResolvedValue({
      id: transactionId,
      userId,
      type: "EXPENSE",
      amount: "450",
      merchant: "Swiggy",
    })

    const response = await app.inject({
      method: "GET",
      url: `/api/transactions/${transactionId}?userId=${userId}`,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json().data.id).toBe(transactionId)
  })

  it("GET /api/transactions/:id returns 404 when missing", async () => {
    transactionService.getTransactionById.mockResolvedValue(null)

    const response = await app.inject({
      method: "GET",
      url: `/api/transactions/${transactionId}?userId=${userId}`,
    })

    expect(response.statusCode).toBe(404)
  })

  it("PATCH /api/transactions/:id updates a transaction", async () => {
    transactionService.updateTransaction.mockResolvedValue({
      id: transactionId,
      merchant: "Zomato",
    })

    const response = await app.inject({
      method: "PATCH",
      url: `/api/transactions/${transactionId}?userId=${userId}`,
      payload: { merchant: "Zomato" },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json().data.merchant).toBe("Zomato")
  })

  it("DELETE /api/transactions/:id deletes a transaction", async () => {
    transactionService.deleteTransaction.mockResolvedValue(true)

    const response = await app.inject({
      method: "DELETE",
      url: `/api/transactions/${transactionId}?userId=${userId}`,
    })

    expect(response.statusCode).toBe(204)
  })

  it("GET /api/financial/summary returns monthly summary", async () => {
    financialService.getMonthlySummary.mockResolvedValue({
      year: 2026,
      month: 9,
      income: "100000",
      expenses: "5000",
      transfers: "20000",
      netSavings: "95000",
    })

    const response = await app.inject({
      method: "GET",
      url: `/api/financial/summary?userId=${userId}&year=2026&month=9`,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json().data.netSavings).toBe("95000")
  })

  it("GET /api/financial/categories returns category summary", async () => {
    financialService.getCategorySummary.mockResolvedValue([
      {
        categoryId: null,
        categoryName: "Other",
        icon: null,
        amount: { toString: () => "3000" },
      },
    ])

    const response = await app.inject({
      method: "GET",
      url: `/api/financial/categories?userId=${userId}&year=2026&month=9`,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      data: [{ category: "Other", amount: "3000" }],
    })
  })

  it("GET /api/financial/merchants returns merchant summary", async () => {
    financialService.getMerchantSummary.mockResolvedValue([
      {
        merchant: "Swiggy",
        amount: { toString: () => "850" },
        transactionCount: 2,
      },
      {
        merchant: "Netflix",
        amount: { toString: () => "500" },
        transactionCount: 1,
      },
    ])

    const response = await app.inject({
      method: "GET",
      url: `/api/financial/merchants?userId=${userId}&year=2026&month=9`,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json().data[0]).toEqual({
      merchant: "Swiggy",
      amount: "850",
      transactionCount: 2,
    })
  })
})
