import { afterEach, describe, expect, it, vi } from "vitest"

import { costOf, priceTable } from "../src/modules/usage/ai-prices.js"
import { reportAiUsage, setAiUsageSink, withAiContext, type AiUsageEntry } from "../src/modules/usage/ai-usage.js"
import { AllowanceService, localDay } from "../src/modules/usage/allowance.service.js"
import { fillDays, planFrom } from "../src/modules/usage/usage-report.js"
import { completeChat } from "../src/modules/ai/chat-completions.js"

describe("AI prices", () => {
  it("prices tokens per million, audio per minute, and local models at nothing", () => {
    expect(costOf({ provider: "isoquant", model: "glm-5.3-flash", inputTokens: 2_000, outputTokens: 400 })).toBeCloseTo(0.0005, 10)
    expect(costOf({ provider: "groq", model: "whisper-large-v3-turbo", inputTokens: 0, outputTokens: 0, audioSeconds: 30 })).toBeCloseTo(0.0003335, 8)
    expect(costOf({ provider: "ollama", model: "llama3", inputTokens: 900, outputTokens: 90 })).toBe(0)
    expect(costOf({ provider: "x", model: "mystery-model", inputTokens: 1, outputTokens: 1 })).toBeNull()
  })

  it("takes overrides from AI_PRICES and ignores broken JSON", () => {
    expect(priceTable('{"glm-5.3-flash":{"input":1,"output":2}}')["glm-5.3-flash"]).toEqual({ input: 1, output: 2 })
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    expect(priceTable("{nope")["glm-5.3-flash"]).toEqual({ input: 0.15, output: 0.5 })
    error.mockRestore()
  })
})

describe("recording AI usage", () => {
  afterEach(() => setAiUsageSink(null))

  it("files each call under the user and feature it was made for, with its cost", async () => {
    const entries: AiUsageEntry[] = []
    setAiUsageSink(async (entry) => entries.push(entry))
    const fetchImpl = vi.fn(async () =>
      Response.json({ choices: [{ message: { content: "{}" } }], usage: { prompt_tokens: 1000, completion_tokens: 200 } }),
    )

    await withAiContext({ userId: "user-1", feature: "CHAT" }, () =>
      completeChat({ name: "isoquant", baseUrl: "https://x", apiKey: "k", model: "glm-5.3-flash", fetchImpl }, { system: "s", user: "u" }),
    )
    reportAiUsage({ provider: "gemini", model: "gemini-3.1-flash-lite", inputTokens: 10, outputTokens: 5 })

    expect(entries[0]).toMatchObject({ userId: "user-1", feature: "CHAT", provider: "isoquant", inputTokens: 1000, outputTokens: 200 })
    expect(entries[0]!.costUsd).toBeCloseTo(0.00025, 10)
    // Outside any context: no user.
    expect(entries[1]).toMatchObject({ userId: null, provider: "gemini" })
  })

  it("never lets a failed write reach the reply", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    setAiUsageSink(async () => {
      throw new Error("db down")
    })
    expect(() => reportAiUsage({ provider: "isoquant", model: "glm-5.3-flash" })).not.toThrow()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })
})

/** Just enough of Prisma for the allowance. */
function fakeDb(plan: "FREE" | "PRO" = "FREE") {
  const days = new Map<string, { userId: string; day: string; aiUses: number; photos: number }>()
  const key = (userId: string, day: string) => `${userId}|${day}`
  const matches = (row: { aiUses: number; photos: number }, where: Record<string, unknown>) =>
    Object.entries(where).every(([field, test]) => {
      if (field !== "aiUses" && field !== "photos") return true
      const value = row[field]
      const { lt, gt } = test as { lt?: number; gt?: number }
      return (lt === undefined || value < lt) && (gt === undefined || value > gt)
    })
  return {
    days,
    user: { findUnique: vi.fn(async () => ({ plan })) },
    usageDay: {
      upsert: vi.fn(async ({ where, create }) => {
        const k = key(where.userId_day.userId, where.userId_day.day)
        if (!days.has(k)) days.set(k, { aiUses: 0, photos: 0, ...create })
        return days.get(k)
      }),
      updateMany: vi.fn(async ({ where, data }) => {
        const row = days.get(key(where.userId, where.day))
        if (!row || !matches(row, where)) return { count: 0 }
        for (const [field, change] of Object.entries(data) as ["aiUses" | "photos", { increment?: number; decrement?: number }][]) {
          row[field] += (change.increment ?? 0) - (change.decrement ?? 0)
        }
        return { count: 1 }
      }),
      findUnique: vi.fn(async ({ where }) => days.get(key(where.userId_day.userId, where.userId_day.day)) ?? null),
    },
  }
}

describe("AllowanceService", () => {
  const at = new Date("2026-12-08T20:00:00.000Z") // 1:30 am on the 9th in India

  it("allows the free plan's daily uses, then says no, counting the user's own day", async () => {
    const db = fakeDb()
    const allowance = new AllowanceService(db as never, () => ({ ai: 2, photo: 1 }), async () => "Asia/Kolkata", () => at)
    expect(await allowance.take("u", "ai")).toEqual({ ok: true })
    expect(await allowance.take("u", "ai")).toEqual({ ok: true })
    expect(await allowance.take("u", "ai")).toEqual({ ok: false, limit: 2 })
    expect(await allowance.take("u", "photo")).toEqual({ ok: true })
    expect(await allowance.status("u")).toMatchObject({ plan: "FREE", day: "2026-12-09", ai: { used: 2, limit: 2 }, photo: { used: 1, limit: 1 } })

    await allowance.giveBack("u", "ai")
    expect(await allowance.take("u", "ai")).toEqual({ ok: true })
  })

  it("never stops PRO, but still counts", async () => {
    const db = fakeDb("PRO")
    const allowance = new AllowanceService(db as never, () => ({ ai: 0, photo: 0 }), async () => "Asia/Kolkata", () => at)
    expect(await allowance.take("u", "ai")).toEqual({ ok: true })
    expect(await allowance.take("u", "ai")).toEqual({ ok: true })
    expect(await allowance.status("u")).toMatchObject({ plan: "PRO", ai: { used: 2, limit: null } })
  })

  it("falls back to India's date for an unknown time zone", () => {
    expect(localDay(at, "Not/AZone")).toBe("2026-12-09")
  })
})

describe("planning numbers", () => {
  it("works out the cost of an AI message, a photo, and a free user at the limit", () => {
    const plan = planFrom({
      byFeature: [
        { feature: "CHAT", calls: 90, costUsd: 0.027 },
        { feature: "TELEGRAM", calls: 10, costUsd: 0.003 },
        { feature: "PHOTO", calls: 10, costUsd: 0.01 },
      ],
      limits: { ai: 10, photo: 2 },
      totalCostUsd: 0.04,
      activeUsers: 4,
      days: 15,
    })
    expect(plan.costPerAiUse).toBeCloseTo(0.0003, 10)
    expect(plan.costPerPhoto).toBeCloseTo(0.001, 10)
    expect(plan.freeUserMaxPerMonth).toBeCloseTo(30 * (10 * 0.0003 + 2 * 0.001), 10)
    expect(plan.activeUserPerMonth).toBeCloseTo((0.04 / 4) * 2, 10)
  })

  it("has nothing to say before any calls", () => {
    expect(planFrom({ byFeature: [], limits: { ai: 10, photo: 2 }, totalCostUsd: 0, activeUsers: 0, days: 30 })).toMatchObject({
      costPerAiUse: null,
      freeUserMaxPerMonth: null,
      activeUserPerMonth: null,
    })
  })

  it("fills the days nothing happened", () => {
    const days = fillDays([{ day: "2026-12-02", calls: 3, costUsd: 0.01 }], new Date("2026-12-01T00:00:00.000Z"), 3, "Asia/Kolkata")
    expect(days).toEqual([
      { day: "2026-12-01", calls: 0, costUsd: 0 },
      { day: "2026-12-02", calls: 3, costUsd: 0.01 },
      { day: "2026-12-03", calls: 0, costUsd: 0 },
    ])
  })
})
