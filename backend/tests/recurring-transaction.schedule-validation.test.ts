import { beforeEach, describe, expect, it, vi } from "vitest"

import { withSessionCookie } from "./with-session.js"
import { Prisma } from "../src/generated/prisma/client.js"

import { RecurringTransactionService } from "../src/modules/recurring-transactions/recurring-transaction.service.js"
import {
  endBeforeStartMessage,
  nextRunAfterEndMessage,
  nextRunBeforeStartMessage,
} from "../src/modules/recurring-transactions/recurring-transaction.validation.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b7e1c2d3-4f5a-6789-abcd-ef0123456789"
const categoryId = "c1a2b3c4-d5e6-4789-a012-3456789abcde"
const recurringId = "d4e5f6a7-b8c9-4012-8ef0-123456789abc"

const repository = {
  create: vi.fn(),
  findMany: vi.fn(),
  findById: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}

const recurringTransactionService = new RecurringTransactionService(
  repository as unknown as ConstructorParameters<typeof RecurringTransactionService>[0],
)

const { userService, categoryService } = vi.hoisted(() => ({
  userService: { getUserById: vi.fn() },
  categoryService: { getCategoryById: vi.fn() },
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
  telegramWebhook: vi.fn(async () => ({ ok: true })),
  createTelegramWebhook: vi.fn(),
}))

vi.mock("../src/db/prisma.js", () => ({
  prisma: {},
}))

const start = "2026-10-01T00:00:00.000Z"
const next = "2026-10-01T00:00:00.000Z"
const end = "2026-12-31T00:00:00.000Z"

function record(overrides: Record<string, unknown> = {}) {
  return {
    id: recurringId,
    userId,
    categoryId,
    type: "EXPENSE",
    amount: new Prisma.Decimal("25000"),
    currency: "INR",
    merchant: "Rent",
    description: null,
    frequency: "MONTHLY",
    nextRunDate: new Date(next),
    startDate: new Date(start),
    endDate: new Date(end),
    isActive: true,
    category: { id: categoryId, name: "Rent & Housing" },
    createdAt: new Date(start),
    updatedAt: new Date(start),
    ...overrides,
  }
}

function createBody(overrides: Record<string, unknown> = {}) {
  return {
    type: "EXPENSE",
    amount: 25000,
    currency: "INR",
    frequency: "MONTHLY",
    startDate: start,
    nextRunDate: next,
    endDate: end,
    ...overrides,
  }
}

describe("recurring schedule validation", () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>

  async function buildTestApp() {
    const { buildApp } = await import("../src/app.js")
    const instance = buildApp()
    await instance.ready()
    return withSessionCookie(instance)
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    userService.getUserById.mockImplementation(async (id: string) =>
      id === userId || id === otherUserId ? { id } : null,
    )
    categoryService.getCategoryById.mockResolvedValue({ id: categoryId, name: "Rent" })
    repository.create.mockImplementation(async (input) =>
      record({
        ...input,
        amount: new Prisma.Decimal(String(input.amount)),
      }),
    )
    repository.findById.mockImplementation(async (ownerId: string) =>
      ownerId === userId ? record() : null,
    )
    repository.update.mockResolvedValue({ count: 1 })
    repository.findById.mockImplementation(async (ownerId: string) =>
      ownerId === userId ? record() : null,
    )
    app = await buildTestApp()
  })

  async function post(payload: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: `/api/recurring-transactions?userId=${userId}`,
      payload,
    })
  }

  async function patch(payload: Record<string, unknown>, ownerId = userId) {
    return app.inject({
      method: "PATCH",
      url: `/api/recurring-transactions/${recurringId}?userId=${ownerId}`,
      payload,
    })
  }

  it("creates a recurring transaction with valid dates", async () => {
    const response = await post(createBody({ nextRunDate: "2026-11-01T00:00:00.000Z" }))

    expect(response.statusCode).toBe(201)
  })

  it("allows startDate equal to nextRunDate", async () => {
    const response = await post(createBody())

    expect(response.statusCode).toBe(201)
  })

  it("rejects startDate after nextRunDate", async () => {
    const response = await post(
      createBody({
        startDate: "2026-10-01T00:00:00.000Z",
        nextRunDate: "2026-09-20T00:00:00.000Z",
      }),
    )

    expect(response.statusCode).toBe(400)
    expect(response.json().error.message).toBe(nextRunBeforeStartMessage)
  })

  it("allows startDate equal to endDate", async () => {
    const response = await post(
      createBody({
        nextRunDate: start,
        endDate: start,
      }),
    )

    expect(response.statusCode).toBe(201)
  })

  it("rejects startDate after endDate", async () => {
    const response = await post(
      createBody({
        startDate: "2026-10-01T00:00:00.000Z",
        nextRunDate: "2026-09-15T00:00:00.000Z",
        endDate: "2026-09-30T00:00:00.000Z",
      }),
    )

    expect(response.statusCode).toBe(400)
    expect(response.json().error.message).toBe(nextRunBeforeStartMessage)
  })

  it("rejects an endDate before startDate when nextRunDate is valid", async () => {
    const response = await post(
      createBody({
        startDate: "2026-10-01T00:00:00.000Z",
        nextRunDate: "2026-10-01T00:00:00.000Z",
        endDate: "2026-09-30T00:00:00.000Z",
      }),
    )

    expect(response.statusCode).toBe(400)
    expect(response.json().error.message).toBe(endBeforeStartMessage)
  })

  it("allows nextRunDate equal to endDate", async () => {
    const response = await post(
      createBody({
        startDate: "2026-10-01T00:00:00.000Z",
        nextRunDate: "2026-12-31T00:00:00.000Z",
        endDate: "2026-12-31T00:00:00.000Z",
      }),
    )

    expect(response.statusCode).toBe(201)
  })

  it("rejects nextRunDate after endDate", async () => {
    const response = await post(
      createBody({
        startDate: "2026-10-01T00:00:00.000Z",
        nextRunDate: "2026-11-01T00:00:00.000Z",
        endDate: "2026-10-15T00:00:00.000Z",
      }),
    )

    expect(response.statusCode).toBe(400)
    expect(response.json().error.message).toBe(nextRunAfterEndMessage)
  })

  it("allows a recurring transaction without an endDate", async () => {
    const response = await post(createBody({ endDate: null }))

    expect(response.statusCode).toBe(201)
  })

  it("updates nextRunDate when it stays inside the schedule", async () => {
    repository.findById.mockResolvedValueOnce(record()).mockResolvedValueOnce(
      record({ nextRunDate: new Date("2026-11-01T00:00:00.000Z") }),
    )

    const response = await patch({ nextRunDate: "2026-11-01T00:00:00.000Z" })

    expect(response.statusCode).toBe(200)
  })

  it("rejects a nextRunDate before the saved startDate", async () => {
    const response = await patch({ nextRunDate: "2026-09-01T00:00:00.000Z" })

    expect(response.statusCode).toBe(400)
    expect(response.json().error.message).toBe(nextRunBeforeStartMessage)
    expect(repository.update).not.toHaveBeenCalled()
  })

  it("updates endDate when it stays after the saved dates", async () => {
    repository.findById.mockResolvedValueOnce(record()).mockResolvedValueOnce(
      record({ endDate: new Date("2027-01-31T00:00:00.000Z") }),
    )

    const response = await patch({ endDate: "2027-01-31T00:00:00.000Z" })

    expect(response.statusCode).toBe(200)
  })

  it("rejects an endDate before the saved startDate", async () => {
    const response = await patch({ endDate: "2026-09-01T00:00:00.000Z" })

    expect(response.statusCode).toBe(400)
    expect(response.json().error.message).toBe(endBeforeStartMessage)
  })

  it("rejects an endDate before the saved nextRunDate", async () => {
    repository.findById.mockResolvedValue(
      record({ nextRunDate: new Date("2026-11-15T00:00:00.000Z") }),
    )

    const response = await patch({ endDate: "2026-11-01T00:00:00.000Z" })

    expect(response.statusCode).toBe(400)
    expect(response.json().error.message).toBe(nextRunAfterEndMessage)
  })

  it("updates startDate when the saved schedule stays valid", async () => {
    repository.findById.mockResolvedValueOnce(record()).mockResolvedValueOnce(record())

    const response = await patch({ startDate: "2026-10-01T00:00:00.000Z" })

    expect(response.statusCode).toBe(200)
  })

  it("rejects a startDate after the saved nextRunDate", async () => {
    const response = await patch({ startDate: "2026-11-01T00:00:00.000Z" })

    expect(response.statusCode).toBe(400)
    expect(response.json().error.message).toBe(nextRunBeforeStartMessage)
  })

  it("rejects a startDate after the saved endDate", async () => {
    repository.findById.mockResolvedValue(
      record({ nextRunDate: new Date("2027-02-01T00:00:00.000Z") }),
    )

    const response = await patch({ startDate: "2027-01-15T00:00:00.000Z" })

    expect(response.statusCode).toBe(400)
    expect(response.json().error.message).toBe(endBeforeStartMessage)
  })

  it("allows clearing endDate", async () => {
    repository.findById.mockResolvedValueOnce(record()).mockResolvedValueOnce(
      record({ endDate: null }),
    )

    const response = await patch({ endDate: null })

    expect(response.statusCode).toBe(200)
    expect(repository.update).toHaveBeenCalled()
  })

  it("ignores a spoofed userId and updates the authenticated user's recurring transaction", async () => {
    const response = await patch(
      { nextRunDate: "2026-11-01T00:00:00.000Z" },
      otherUserId,
    )

    expect(response.statusCode).toBe(200)
    expect(repository.findById).toHaveBeenCalledWith(userId, recurringId)
    expect(repository.update).toHaveBeenCalled()
  })
})
