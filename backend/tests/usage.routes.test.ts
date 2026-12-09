import { beforeEach, describe, expect, it, vi } from "vitest"

import { withSessionCookie } from "./with-session.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"

const mocks = vi.hoisted(() => {
  process.env.ADMIN_EMAILS = " Admin@Example.com ,other@example.com"
  return {
    who: { email: "user@example.com" },
    allowanceService: { status: vi.fn() },
    usageReportService: { report: vi.fn() },
    planService: { find: vi.fn(), setPlan: vi.fn() },
  }
})

vi.mock("../src/modules/index.js", () => ({
  allowanceService: mocks.allowanceService,
  usageReportService: mocks.usageReportService,
  planService: mocks.planService,
  sessionService: {
    resolveAuthenticatedUser: async (token: string) => (token === "test-session" ? { id: userId, email: mocks.who.email } : null),
  },
}))
vi.mock("../src/modules/telegram/telegram.webhook.js", () => ({ telegramWebhook: vi.fn(), createTelegramWebhook: vi.fn() }))
vi.mock("../src/db/prisma.js", () => ({ prisma: {} }))

const { buildApp } = await import("../src/app.js")
const { isAdmin } = await import("../src/routes/usage.route.js")

describe("usage routes", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.who.email = "user@example.com"
    mocks.allowanceService.status.mockResolvedValue({ plan: "FREE", day: "2026-12-08", ai: { used: 3, limit: 10 }, photo: { used: 0, limit: 2 } })
  })

  it("tells a user their own allowance, and whether they're an admin", async () => {
    const app = withSessionCookie(buildApp())
    const mine = await app.inject({ method: "GET", url: "/api/usage" })
    expect(mine.json().data).toMatchObject({ plan: "FREE", ai: { used: 3, limit: 10 }, isAdmin: false })
    expect(mocks.allowanceService.status).toHaveBeenCalledWith(userId)
    expect((await buildApp().inject({ method: "GET", url: "/api/usage" })).statusCode).toBe(401)

    mocks.who.email = "admin@example.com"
    expect((await app.inject({ method: "GET", url: "/api/usage" })).json().data.isAdmin).toBe(true)
  })

  it("hides the admin routes from everyone else", async () => {
    const app = withSessionCookie(buildApp())
    expect((await app.inject({ method: "GET", url: "/api/admin/ai-usage" })).statusCode).toBe(404)
    expect((await app.inject({ method: "GET", url: "/api/admin/users" })).statusCode).toBe(404)
    expect((await app.inject({ method: "PATCH", url: `/api/admin/users/${userId}/plan`, payload: { plan: "PRO" } })).statusCode).toBe(404)
    expect(mocks.usageReportService.report).not.toHaveBeenCalled()
    expect(mocks.planService.setPlan).not.toHaveBeenCalled()
  })

  it("gives admins the spend report, finds users and changes plans", async () => {
    mocks.who.email = "admin@example.com"
    const app = withSessionCookie(buildApp())
    mocks.usageReportService.report.mockResolvedValue({ days: 7, totals: { calls: 4 } })
    const report = await app.inject({ method: "GET", url: "/api/admin/ai-usage?days=7" })
    expect(report.json().data).toMatchObject({ days: 7, totals: { calls: 4 } })
    expect(mocks.usageReportService.report).toHaveBeenCalledWith(7)
    expect((await app.inject({ method: "GET", url: "/api/admin/ai-usage?days=999" })).statusCode).toBe(400)

    mocks.planService.find.mockResolvedValue([{ id: userId, email: "a@b.c", plan: "FREE" }])
    expect((await app.inject({ method: "GET", url: "/api/admin/users?query=a%40b" })).json().data).toHaveLength(1)
    expect(mocks.planService.find).toHaveBeenCalledWith("a@b")

    mocks.planService.setPlan.mockResolvedValue("PRO")
    const changed = await app.inject({ method: "PATCH", url: `/api/admin/users/${userId}/plan`, payload: { plan: "PRO" } })
    expect(changed.json().data).toEqual({ id: userId, plan: "PRO" })
    expect((await app.inject({ method: "PATCH", url: `/api/admin/users/${userId}/plan`, payload: { plan: "GOLD" } })).statusCode).toBe(400)
    mocks.planService.setPlan.mockResolvedValue(null)
    expect((await app.inject({ method: "PATCH", url: `/api/admin/users/${userId}/plan`, payload: { plan: "PRO" } })).statusCode).toBe(404)
  })

  it("matches admin emails ignoring case and spaces", () => {
    expect(isAdmin("ADMIN@example.com", ["admin@example.com"])).toBe(true)
    expect(isAdmin(null, ["admin@example.com"])).toBe(false)
    expect(isAdmin("x@example.com", [])).toBe(false)
  })
})
