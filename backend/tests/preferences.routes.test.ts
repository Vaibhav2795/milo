import { beforeEach, describe, expect, it, vi } from "vitest"

import { withSessionCookie } from "./with-session.js"

import { PreferencesUserNotFoundError } from "../src/modules/preferences/preferences.errors.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"

const { preferencesService } = vi.hoisted(() => ({
  preferencesService: {
    getOrCreate: vi.fn(),
    update: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  preferencesService,
  transactionService: {},
  financialService: {},
  budgetService: {},
  goalService: {},
  goalContributionService: {},
  dashboardService: {},
  insightsService: {},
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

describe("user preferences routes", () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>

  async function buildTestApp() {
    const { buildApp } = await import("../src/app.js")
    const instance = buildApp()
    await instance.ready()
    return withSessionCookie(instance)
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    preferencesService.getOrCreate.mockResolvedValue({
      language: "HINGLISH",
      currency: "INR",
      timezone: "Asia/Kolkata",
    })
    app = await buildTestApp()
  })

  it("returns existing preferences", async () => {
    preferencesService.getOrCreate.mockResolvedValue({
      language: "HINDI",
      currency: "INR",
      timezone: "Asia/Kolkata",
    })

    const response = await app.inject({
      method: "GET",
      url: `/api/users/preferences?userId=${userId}`,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      data: {
        language: "HINDI",
        currency: "INR",
        timezone: "Asia/Kolkata",
      },
    })
  })

  it("rejects an invalid language", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/users/preferences?userId=${userId}`,
      payload: { language: "FRENCH" },
    })

    expect(response.statusCode).toBe(400)
    expect(preferencesService.update).not.toHaveBeenCalled()
  })

  it("rejects an invalid currency", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/users/preferences?userId=${userId}`,
      payload: { currency: "inr" },
    })

    expect(response.statusCode).toBe(400)
  })

  it("rejects an invalid timezone", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/users/preferences?userId=${userId}`,
      payload: { timezone: "Not/AZone" },
    })

    expect(response.statusCode).toBe(400)
  })

  it("returns 404 when the user is missing", async () => {
    preferencesService.getOrCreate.mockRejectedValue(new PreferencesUserNotFoundError())

    const response = await app.inject({
      method: "GET",
      url: `/api/users/preferences?userId=${userId}`,
    })

    expect(response.statusCode).toBe(404)
  })
})
