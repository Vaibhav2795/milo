import { beforeEach, describe, expect, it, vi } from "vitest"

import { withSessionCookie } from "./with-session.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"

const { categoryService } = vi.hoisted(() => ({
  categoryService: {
    listForUser: vi.fn(),
    create: vi.fn(),
    rename: vi.fn(),
    usage: vi.fn(),
    delete: vi.fn(),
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
  sessionService: {
    resolveAuthenticatedUser: async (token: string) =>
      token === "test-session" ? { id: userId, email: "user@example.com" } : null,
  },
}))

vi.mock("../src/modules/telegram/telegram.webhook.js", () => ({
  telegramWebhook: vi.fn(),
  createTelegramWebhook: vi.fn(),
}))

vi.mock("../src/db/prisma.js", () => ({
  prisma: {},
}))

const { buildApp } = await import("../src/app.js")
const { CategoryExistsError, CategoryNotFoundError } = await import("../src/modules/categories/category.service.js")

const at = new Date("2026-01-01T00:00:00.000Z")
const food = { id: "a85c5226-9ac2-4790-b3b4-99d206c7385e", userId: null, name: "Food", slug: "food", icon: "🍔", glyph: null, tone: null, createdAt: at, updatedAt: at }
const mine = {
  id: "b7e1c2d3-4f5a-6789-abcd-ef0123456789",
  userId,
  name: "Food and Supplements",
  slug: "food-and-supplements",
  icon: null,
  glyph: "heart",
  tone: "teal",
  createdAt: at,
  updatedAt: at,
}

describe("category routes", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("lists the built-in categories and the user's own, and needs a session", async () => {
    categoryService.listForUser.mockResolvedValue([food, mine])
    const response = await withSessionCookie(buildApp()).inject({ method: "GET", url: "/api/categories" })

    expect(response.statusCode).toBe(200)
    expect(response.json().data).toEqual([
      { id: food.id, name: "Food", slug: "food", icon: "🍔", glyph: null, tone: null, custom: false },
      { id: mine.id, name: "Food and Supplements", slug: "food-and-supplements", icon: null, glyph: "heart", tone: "teal", custom: true },
    ])
    expect(categoryService.listForUser).toHaveBeenCalledWith(userId)
    expect((await buildApp().inject({ method: "GET", url: "/api/categories" })).statusCode).toBe(401)
  })

  it("makes one, and hands back the existing one when the name is taken", async () => {
    const app = withSessionCookie(buildApp())
    categoryService.create.mockResolvedValue(mine)
    const made = await app.inject({ method: "POST", url: "/api/categories", payload: { name: "food and supplements" } })
    expect(made.statusCode).toBe(201)
    expect(made.json().data).toMatchObject({ name: "Food and Supplements", glyph: "heart", custom: true })
    expect(categoryService.create).toHaveBeenCalledWith(userId, "food and supplements")

    categoryService.create.mockRejectedValue(new CategoryExistsError(food as never))
    const taken = await app.inject({ method: "POST", url: "/api/categories", payload: { name: "foods" } })
    expect(taken.statusCode).toBe(409)
    expect(taken.json()).toMatchObject({ error: { code: "CATEGORY_EXISTS" }, data: { id: food.id, name: "Food" } })

    expect((await app.inject({ method: "POST", url: "/api/categories", payload: { name: "" } })).statusCode).toBe(400)
    expect((await app.inject({ method: "POST", url: "/api/categories", payload: { name: "Gym", userId: "x" } })).statusCode).toBe(400)
  })

  it("renames and deletes only the user's own", async () => {
    const app = withSessionCookie(buildApp())
    categoryService.rename.mockResolvedValue({ ...mine, name: "Supplements" })
    const renamed = await app.inject({ method: "PATCH", url: `/api/categories/${mine.id}`, payload: { name: "Supplements" } })
    expect(renamed.json().data.name).toBe("Supplements")
    expect(categoryService.rename).toHaveBeenCalledWith(userId, mine.id, "Supplements")

    categoryService.usage.mockResolvedValue({ transactions: 3, budgets: 1, rules: 0 })
    const usage = await app.inject({ method: "GET", url: `/api/categories/${mine.id}/usage` })
    expect(usage.json().data).toEqual({ transactions: 3, budgets: 1, rules: 0 })

    categoryService.delete.mockResolvedValue({ category: mine, movedTo: { ...food, name: "Other", slug: "other" }, transactions: 3, budgets: 1, rules: 0 })
    const deleted = await app.inject({ method: "DELETE", url: `/api/categories/${mine.id}` })
    expect(deleted.json().data).toMatchObject({ movedTo: { name: "Other" }, transactions: 3, budgets: 1 })

    // A built-in category, or someone else's, is not found.
    categoryService.delete.mockRejectedValue(new CategoryNotFoundError())
    expect((await app.inject({ method: "DELETE", url: `/api/categories/${food.id}` })).statusCode).toBe(404)
    expect((await app.inject({ method: "DELETE", url: "/api/categories/nope" })).statusCode).toBe(404)
  })
})
