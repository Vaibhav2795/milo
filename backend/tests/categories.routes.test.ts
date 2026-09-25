import { beforeEach, describe, expect, it, vi } from "vitest"

const { categoryService } = vi.hoisted(() => ({
  categoryService: {
    getCategories: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  categoryService,
  transactionService: {},
  financialService: {},
  budgetService: {},
  goalService: {},
  goalContributionService: {},
  dashboardService: {},
  insightsService: {},
  userService: {},
  preferencesService: {},
  telegramUpdateRepository: {},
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

describe("category catalog route", () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>

  async function buildTestApp() {
    const { buildApp } = await import("../src/app.js")
    const instance = buildApp()
    await instance.ready()
    return instance
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    app = await buildTestApp()
  })

  it("returns the category catalog", async () => {
    categoryService.getCategories.mockResolvedValue([
      {
        id: "a85c5226-9ac2-4790-b3b4-99d206c7385e",
        name: "Food",
        slug: "food",
        icon: "🍔",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
      {
        id: "b7e1c2d3-4f5a-6789-abcd-ef0123456789",
        name: "Transport",
        slug: "transport",
        icon: null,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    ])

    const response = await app.inject({
      method: "GET",
      url: "/api/categories",
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      data: [
        {
          id: "a85c5226-9ac2-4790-b3b4-99d206c7385e",
          name: "Food",
          slug: "food",
          icon: "🍔",
        },
        {
          id: "b7e1c2d3-4f5a-6789-abcd-ef0123456789",
          name: "Transport",
          slug: "transport",
          icon: null,
        },
      ],
    })
    expect(categoryService.getCategories).toHaveBeenCalledOnce()
  })
})
