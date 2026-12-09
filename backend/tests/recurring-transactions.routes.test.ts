import { beforeEach, describe, expect, it, vi } from "vitest"

import { withSessionCookie } from "./with-session.js"
import { Prisma } from "../src/generated/prisma/client.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b7e1c2d3-4f5a-6789-abcd-ef0123456789"
const categoryId = "c1a2b3c4-d5e6-4789-a012-3456789abcde"
const recurringId = "d4e5f6a7-b8c9-4012-8ef0-123456789abc"

const { recurringTransactionService, userService, categoryService } = vi.hoisted(() => ({
  recurringTransactionService: {
    createRecurringTransaction: vi.fn(),
    getRecurringTransactions: vi.fn(),
    getRecurringTransactionById: vi.fn(),
    updateRecurringTransaction: vi.fn(),
    deleteRecurringTransaction: vi.fn(),
  },
  userService: {
    getUserById: vi.fn(),
  },
  categoryService: {
    findForUser: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  recurringTransactionService,
  userService,
  categoryService,
  transactionService: {},
  financialService: {},
  budgetService: {},
  goalService: {},
  goalContributionService: {},
  dashboardService: {},
  insightsService: {},
  preferencesService: {},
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

const body = {
  type: "EXPENSE",
  amount: 25000,
  currency: "INR",
  merchant: "Rent",
  categoryId,
  description: "Monthly house rent",
  frequency: "MONTHLY",
  startDate: "2026-10-01T00:00:00.000Z",
  nextRunDate: "2026-10-01T00:00:00.000Z",
  endDate: null,
  isActive: true,
}

function makeRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: recurringId,
    userId,
    categoryId,
    type: "EXPENSE",
    amount: new Prisma.Decimal("25000"),
    currency: "INR",
    merchant: "Rent",
    description: "Monthly house rent",
    frequency: "MONTHLY",
    nextRunDate: new Date("2026-10-01T00:00:00.000Z"),
    startDate: new Date("2026-10-01T00:00:00.000Z"),
    endDate: null,
    isActive: true,
    category: { id: categoryId, name: "Rent & Housing" },
    createdAt: new Date("2026-09-24T00:00:00.000Z"),
    updatedAt: new Date("2026-09-24T00:00:00.000Z"),
    ...overrides,
  }
}

describe("recurring transaction routes", () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>

  async function buildTestApp() {
    const { buildApp } = await import("../src/app.js")
    const instance = buildApp()
    await instance.ready()
    return withSessionCookie(instance)
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    userService.getUserById.mockResolvedValue({ id: userId })
    categoryService.findForUser.mockResolvedValue({
      id: categoryId,
      name: "Rent & Housing",
    })
    recurringTransactionService.createRecurringTransaction.mockResolvedValue(makeRecord())
    recurringTransactionService.getRecurringTransactions.mockResolvedValue([makeRecord()])
    recurringTransactionService.getRecurringTransactionById.mockResolvedValue(makeRecord())
    recurringTransactionService.updateRecurringTransaction.mockResolvedValue(makeRecord())
    recurringTransactionService.deleteRecurringTransaction.mockResolvedValue(true)
    app = await buildTestApp()
  })

  it("creates a recurring transaction", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/recurring-transactions?userId=${userId}`,
      payload: body,
    })

    expect(response.statusCode).toBe(201)
    expect(response.json().data.id).toBe(recurringId)
    expect(response.json().data.amount).toBe("25000")
  })

  it.each(["EXPENSE", "INCOME", "TRANSFER"] as const)(
    "creates a recurring %s",
    async (type) => {
      recurringTransactionService.createRecurringTransaction.mockResolvedValue(
        makeRecord({ type }),
      )

      const response = await app.inject({
        method: "POST",
        url: `/api/recurring-transactions?userId=${userId}`,
        payload: { ...body, type },
      })

      expect(response.statusCode).toBe(201)
      expect(response.json().data.type).toBe(type)
    },
  )

  it("lists recurring transactions", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/recurring-transactions?userId=${userId}`,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json().meta).toEqual({ total: 1 })
    expect(recurringTransactionService.getRecurringTransactions).toHaveBeenCalledWith({
      userId,
      isActive: undefined,
    })
  })

  it("lists active recurring transactions", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/recurring-transactions?userId=${userId}&isActive=true`,
    })

    expect(response.statusCode).toBe(200)
    expect(recurringTransactionService.getRecurringTransactions).toHaveBeenCalledWith({
      userId,
      isActive: true,
    })
  })

  it("lists inactive recurring transactions", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/recurring-transactions?userId=${userId}&isActive=false`,
    })

    expect(response.statusCode).toBe(200)
    expect(recurringTransactionService.getRecurringTransactions).toHaveBeenCalledWith({
      userId,
      isActive: false,
    })
  })

  it("gets a recurring transaction by id", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/recurring-transactions/${recurringId}?userId=${userId}`,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json().data.category).toEqual({
      id: categoryId,
      name: "Rent & Housing",
    })
  })

  it("updates a recurring transaction", async () => {
    recurringTransactionService.updateRecurringTransaction.mockResolvedValue(
      makeRecord({ merchant: "Office rent" }),
    )

    const response = await app.inject({
      method: "PATCH",
      url: `/api/recurring-transactions/${recurringId}?userId=${userId}`,
      payload: { merchant: "Office rent" },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json().data.merchant).toBe("Office rent")
  })

  it("pauses a recurring transaction", async () => {
    recurringTransactionService.updateRecurringTransaction.mockResolvedValue(
      makeRecord({ isActive: false }),
    )

    const response = await app.inject({
      method: "PATCH",
      url: `/api/recurring-transactions/${recurringId}?userId=${userId}`,
      payload: { isActive: false },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json().data.isActive).toBe(false)
    expect(recurringTransactionService.updateRecurringTransaction).toHaveBeenCalledWith(
      userId,
      recurringId,
      { isActive: false },
    )
  })

  it("resumes a recurring transaction", async () => {
    recurringTransactionService.updateRecurringTransaction.mockResolvedValue(
      makeRecord({ isActive: true }),
    )

    const response = await app.inject({
      method: "PATCH",
      url: `/api/recurring-transactions/${recurringId}?userId=${userId}`,
      payload: { isActive: true },
    })

    expect(response.json().data.isActive).toBe(true)
  })

  it("deletes a recurring transaction", async () => {
    const response = await app.inject({
      method: "DELETE",
      url: `/api/recurring-transactions/${recurringId}?userId=${userId}`,
    })

    expect(response.statusCode).toBe(204)
  })

  it("ignores an invalid client user id", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/recurring-transactions?userId=not-a-uuid",
    })

    expect(response.statusCode).toBe(200)
    expect(recurringTransactionService.getRecurringTransactions).toHaveBeenCalledWith(
      expect.objectContaining({ userId }),
    )
  })

  it("rejects an invalid recurring transaction id", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/recurring-transactions/not-a-uuid?userId=${userId}`,
    })

    expect(response.statusCode).toBe(400)
  })

  it("rejects an invalid body", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/recurring-transactions?userId=${userId}`,
      payload: { ...body, amount: 0 },
    })

    expect(response.statusCode).toBe(400)
    expect(recurringTransactionService.createRecurringTransaction).not.toHaveBeenCalled()
  })

  it("returns 404 when the user is missing", async () => {
    userService.getUserById.mockResolvedValue(null)

    const response = await app.inject({
      method: "POST",
      url: `/api/recurring-transactions?userId=${userId}`,
      payload: body,
    })

    expect(response.statusCode).toBe(404)
    expect(response.json().error.message).toBe("User not found")
  })

  it("returns 404 when the category is missing", async () => {
    categoryService.findForUser.mockResolvedValue(null)

    const response = await app.inject({
      method: "POST",
      url: `/api/recurring-transactions?userId=${userId}`,
      payload: body,
    })

    expect(response.statusCode).toBe(404)
    expect(response.json().error.message).toBe("Category not found")
  })

  it("returns 404 when the recurring transaction is missing", async () => {
    recurringTransactionService.getRecurringTransactionById.mockResolvedValue(null)

    const response = await app.inject({
      method: "GET",
      url: `/api/recurring-transactions/${recurringId}?userId=${userId}`,
    })

    expect(response.statusCode).toBe(404)
    expect(response.json().error.message).toBe("Recurring transaction not found")
  })

  it("does not reveal another user's recurring transaction", async () => {
    userService.getUserById.mockImplementation(async (id: string) => ({ id }))
    recurringTransactionService.getRecurringTransactionById.mockResolvedValue(null)

    const response = await app.inject({
      method: "GET",
      url: `/api/recurring-transactions/${recurringId}?userId=${otherUserId}`,
    })

    expect(response.statusCode).toBe(404)
    expect(recurringTransactionService.getRecurringTransactionById).toHaveBeenCalledWith(
      userId,
      recurringId,
    )
  })

  it("serializes the amount as a decimal string", async () => {
    recurringTransactionService.getRecurringTransactionById.mockResolvedValue(
      makeRecord({ amount: new Prisma.Decimal("25000.50") }),
    )

    const response = await app.inject({
      method: "GET",
      url: `/api/recurring-transactions/${recurringId}?userId=${userId}`,
    })

    expect(response.json().data.amount).toBe("25000.5")
  })
})
