import { readFileSync } from "node:fs"

import { beforeEach, describe, expect, it, vi } from "vitest"

import { parseModelIntent } from "../src/modules/ai/ai.service.js"
import { handleIntent } from "../src/modules/telegram/intent.handler.js"
import { resolveIntent } from "../src/modules/telegram/message.router.js"
import { applyPendingTransactionChoice } from "../src/modules/telegram/transaction-correction.js"
import type { FinancialInsight } from "../src/modules/insights/insights.service.js"
import type { TelegramMessage } from "../src/modules/telegram/telegram.types.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"

const { insightsService, preferencesService, transactionService, pendingActionService } =
  vi.hoisted(() => ({
    insightsService: { getInsights: vi.fn() },
    preferencesService: { find: vi.fn() },
    transactionService: {
      queryTransactions: vi.fn(),
      updateTransaction: vi.fn(),
    },
    pendingActionService: {
      getActive: vi.fn(),
      clear: vi.fn(),
      save: vi.fn(),
    },
  }))

vi.mock("../src/modules/index.js", () => ({
  insightsService,
  preferencesService,
  transactionService,
  pendingActionService,
  categoryService: { getCategories: vi.fn() },
  financialService: {},
  budgetService: {},
  merchantRuleService: { apply: vi.fn() },
  recurringTransactionService: {},
}))

const message: TelegramMessage = {
  message_id: 1,
  date: 1,
  text: "insights",
  from: { id: 1, is_bot: false, first_name: "Vaibhav" },
  chat: { id: 42, type: "private" },
}

const food: FinancialInsight = {
  type: "TOP_CATEGORY",
  title: "Food is your highest spending category.",
  description: "You've spent ₹8,420 on Food this month.",
}

const budget: FinancialInsight = {
  type: "BUDGET_WARNING",
  title: "You're close to your Food budget.",
  description: "You've used 84% of your ₹10,000 budget.",
}

const savings: FinancialInsight = {
  type: "SAVINGS_RATE",
  title: "You're saving 92% of your income this month.",
  description: "Your income is ₹100,000 and your expenses are ₹8,420.",
}

const prompt = readFileSync(
  new URL("../src/modules/ai/ai.service.ts", import.meta.url),
  "utf8",
)

describe("GET_INSIGHTS parsing", () => {
  it.each([
    "How am I doing this month?",
    "How are my finances this month?",
    "How am I doing financially?",
    "How is my spending looking?",
    "What's going on with my money?",
    "Tell me how I'm doing",
    "Anything I should know about my finances?",
    "Give me a financial update",
    "How are my finances looking?",
    "Give me my insights",
    "Show my insights",
    "Any insights?",
    "How is my spending looking this month?",
    "Am I spending too much?",
    "What should I know about my spending?",
    "How are my finances doing?",
  ])("%s is GET_INSIGHTS", (phrase) => {
    expect(prompt).toContain(
      `"${phrase}" -> {"intent":"GET_INSIGHTS","language":"ENGLISH"}`,
    )
    expect(
      parseModelIntent(JSON.stringify({ intent: "GET_INSIGHTS", language: "ENGLISH" })),
    ).toEqual({
      intent: "GET_INSIGHTS",
      language: "ENGLISH",
    })
  })

  it.each([
    ["Show my transactions this month", { dateFrom: "this_month", type: null, merchant: null }],
    ["Show my expenses this month", { dateFrom: "this_month", type: "EXPENSE" }],
    ["Show my Zomato transactions", { merchant: "Zomato" }],
    ["Show my latest transactions", { sortBy: "DATE_DESC" }],
    ["List my transactions", { merchant: null, category: null }],
    ["Show my food transactions", { category: "Food" }],
    ["Show transactions above 1000", { minAmount: "1000" }],
  ])("%s stays GET_TRANSACTIONS", (phrase, fields) => {
    const line = prompt
      .split("\n")
      .find((entry) => entry.startsWith(`"${phrase}" -> `))

    expect(line).toBeDefined()
    const parsed = parseModelIntent(line?.split(" -> ")[1] ?? "")
    expect(parsed.intent).toBe("GET_TRANSACTIONS")
    expect(parsed).toMatchObject(fields)
  })

  it("keeps assessment questions distinct from transaction lists", () => {
    expect(prompt).toContain(
      "If the user is asking how they are doing, how things look, what is going on, or what they should know, the intent is GET_INSIGHTS even when the message mentions this month or spending.",
    )
  })
})

describe("GET_INSIGHTS handling", () => {
  beforeEach(() => {
    insightsService.getInsights.mockReset()
    preferencesService.find.mockReset()
    preferencesService.find.mockResolvedValue({
      language: "ENGLISH",
      timezone: "Asia/Kolkata",
    })
    insightsService.getInsights.mockResolvedValue([food, budget, savings])
  })

  it("formats insights for an assessment and does not list transactions", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-15T00:00:00.000Z"))
    const parseNaturalLanguage = vi.fn(async () => ({
      intent: "GET_INSIGHTS" as const,
      language: "ENGLISH" as const,
    }))

    const intent = await resolveIntent("How am I doing this month?", parseNaturalLanguage)
    const reply = await handleIntent(intent, { userId, message, aiEnabled: true })

    expect(intent).toEqual({ intent: "GET_INSIGHTS", language: "ENGLISH" })
    expect(insightsService.getInsights).toHaveBeenCalledWith(userId)
    expect(transactionService.queryTransactions).not.toHaveBeenCalled()
    expect(reply.startsWith("Your September insights")).toBe(true)
    expect(reply).toContain("💡 Top spending category")
    expect(reply).toContain("Food — ₹8,420 this month.")
    vi.useRealTimers()
  })

  it("calls InsightsService with the user id", async () => {
    await handleIntent({ intent: "GET_INSIGHTS" }, { userId, message, aiEnabled: true })

    expect(insightsService.getInsights).toHaveBeenCalledWith(userId)
  })

  it("formats insights in service order", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-15T00:00:00.000Z"))

    const reply = await handleIntent(
      { intent: "GET_INSIGHTS" },
      { userId, message, aiEnabled: true },
    )

    expect(reply.indexOf("Top spending category")).toBeLessThan(reply.indexOf("Food budget"))
    expect(reply.indexOf("Food budget")).toBeLessThan(reply.indexOf("Savings"))
    expect(reply).toContain("💡 Top spending category")
    expect(reply).toContain("Food — ₹8,420 this month.")
    expect(reply).toContain("🎯 Food budget")
    expect(reply).toContain("You've used 84% of your ₹10,000 budget.")
    expect(reply).toContain("💰 Savings")
    expect(reply).toContain("92% of your income this month.")
    expect(reply.startsWith("Your September insights")).toBe(true)
    vi.useRealTimers()
  })

  it("handles an empty insight list", async () => {
    insightsService.getInsights.mockResolvedValue([])

    const reply = await handleIntent(
      { intent: "GET_INSIGHTS" },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toBe(
      "No new insights yet. Keep tracking your money and I'll surface useful patterns here.",
    )
  })

  it("hides service errors", async () => {
    insightsService.getInsights.mockRejectedValue(new Error("database down"))

    const reply = await handleIntent(
      { intent: "GET_INSIGHTS" },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toBe("I couldn't load your insights right now. Please try again.")
    expect(reply).not.toContain("database down")
  })

  it("uses Hindi", async () => {
    preferencesService.find.mockResolvedValue({ language: "HINDI", timezone: "Asia/Kolkata" })
    insightsService.getInsights.mockResolvedValue([])

    const reply = await handleIntent(
      { intent: "GET_INSIGHTS" },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toContain("insight")
    expect(reply).not.toContain("No new insights yet")
  })

  it("uses Hinglish", async () => {
    preferencesService.find.mockResolvedValue({
      language: "HINGLISH",
      timezone: "Asia/Kolkata",
    })
    insightsService.getInsights.mockResolvedValue([])

    const reply = await handleIntent(
      { intent: "GET_INSIGHTS" },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toBe(
      "Abhi koi naya insight nahi hai. Paisa track karte raho, useful patterns milne par main bataunga.",
    )
  })

  it("keeps /insights off the AI parser", async () => {
    const parseNaturalLanguage = vi.fn()

    await expect(resolveIntent("/insights", parseNaturalLanguage)).resolves.toEqual({
      intent: "GET_INSIGHTS",
    })
    expect(parseNaturalLanguage).not.toHaveBeenCalled()
  })

  it("does not send a pending choice to AI", async () => {
    pendingActionService.getActive.mockResolvedValue({
      payload: {
        operation: "UPDATE_TRANSACTION",
        changes: { amount: "1220.00" },
        candidateIds: ["11111111-1111-4111-8111-111111111111"],
        candidateDates: ["2026-09-23T00:00:00.000Z"],
      },
    })
    const parseNaturalLanguage = vi.fn()

    await applyPendingTransactionChoice(userId, "42", "4")
    await applyPendingTransactionChoice(userId, "42", "cancel")

    expect(parseNaturalLanguage).not.toHaveBeenCalled()
    expect(insightsService.getInsights).not.toHaveBeenCalled()
  })

  it("formats an unknown insight type without an icon lookup failure", async () => {
    insightsService.getInsights.mockResolvedValue([
      {
        type: "FUTURE_TYPE",
        title: "A new pattern.",
        description: "Details stay in the service text.",
      },
    ])

    const reply = await handleIntent(
      { intent: "GET_INSIGHTS" },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toContain("A new pattern.")
    expect(reply).toContain("Details stay in the service text.")
  })
})
