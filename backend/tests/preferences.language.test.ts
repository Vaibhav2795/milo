import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { handleIntent } from "../src/modules/telegram/intent.handler.js"
import type { TelegramMessage } from "../src/modules/telegram/telegram.types.js"
import type { PreferenceLanguage } from "../src/modules/preferences/preferences.types.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const foodId = "a85c5226-9ac2-4790-b3b4-99d206c7385e"

const { preferencesService, budgetService, categoryService, financialService, transactionService, merchantRuleService } =
  vi.hoisted(() => ({
    preferencesService: {
      find: vi.fn(),
    },
    budgetService: {
      getBudgets: vi.fn(),
    },
    categoryService: {
      getCategories: vi.fn(),
      getCategoryBySlug: vi.fn(),
    },
    financialService: {
      getMonthlySummary: vi.fn(),
      getCategorySummary: vi.fn(),
    },
    transactionService: {
      createTransaction: vi.fn(),
    },
    merchantRuleService: {
      apply: vi.fn(async (_userId: string, merchant: string | null) => ({
        merchant,
        categoryId: null,
      })),
    },
  }))

vi.mock("../src/modules/index.js", () => ({
  preferencesService,
  budgetService,
  categoryService,
  financialService,
  transactionService,
  merchantRuleService,
}))

const message: TelegramMessage = {
  message_id: 9,
  date: 1_758_000_000,
  text: "140 swiggy pe spend hua",
  from: { id: 1, is_bot: false, first_name: "Vaibhav" },
  chat: { id: 1, type: "private" },
}

const saved = (language: PreferenceLanguage) => ({
  language,
  currency: "INR",
  timezone: "Asia/Kolkata",
})

const budgetReplies = {
  ENGLISH: "Food budget: ₹15,000",
  HINDI: "Food का बजट: ₹15,000",
  HINGLISH: "Food ka budget: ₹15,000",
} as const

const transactionReplies = {
  ENGLISH: "₹140 added to Swiggy 🍔",
  HINDI: "₹140 Swiggy में जोड़ दिया 🍔",
  HINGLISH: "₹140 Swiggy mein add kar diya 🍔",
} as const

const summaryMarkers = {
  ENGLISH: "September Summary",
  HINDI: "सितंबर का सारांश",
  HINGLISH: "September ka Summary",
} as const

describe("response language precedence", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-24T08:00:00.000Z"))
    preferencesService.find.mockResolvedValue(null)
    categoryService.getCategories.mockResolvedValue([
      { id: foodId, name: "Food", slug: "food" },
    ])
    categoryService.getCategoryBySlug.mockResolvedValue({
      id: foodId,
      name: "Food",
      slug: "food",
    })
    budgetService.getBudgets.mockResolvedValue([
      {
        id: "budget-1",
        category: { id: foodId, name: "Food" },
        amount: "15000",
        currency: "INR",
        period: "MONTHLY",
        spent: "0",
        remaining: "15000",
        percentage: 0,
        isOverBudget: false,
      },
    ])
    financialService.getMonthlySummary.mockResolvedValue({
      income: { toString: () => "50000" },
      expenses: { toString: () => "1200" },
      transfers: { toString: () => "0" },
      netSavings: { toString: () => "48800" },
    })
    transactionService.createTransaction.mockResolvedValue({
      amount: { toString: () => "140" },
      category: { name: "Food" },
    })
  })

  it.each([
    ["ENGLISH", "HINGLISH"],
    ["HINDI", "ENGLISH"],
    ["HINGLISH", "HINDI"],
    ["ENGLISH", "HINDI"],
  ] as const)(
    "saved %s overrides a %s intent",
    async (preference, detected) => {
      preferencesService.find.mockResolvedValue(saved(preference))

      const reply = await handleIntent(
        {
          intent: "CREATE_TRANSACTION",
          type: "EXPENSE",
          amount: "140",
          merchant: "Swiggy",
          currency: "INR",
          transactionDate: null,
          language: detected,
        },
        { userId, message, aiEnabled: true },
      )

      expect(reply).toContain(transactionReplies[preference])
    },
  )

  it.each(["ENGLISH", "HINDI", "HINGLISH"] as const)(
    "uses a %s intent when no preference exists",
    async (detected) => {
      const reply = await handleIntent(
        {
          intent: "CREATE_TRANSACTION",
          type: "EXPENSE",
          amount: "140",
          merchant: "Swiggy",
          currency: "INR",
          transactionDate: null,
          language: detected,
        },
        { userId, message, aiEnabled: true },
      )

      expect(preferencesService.find).toHaveBeenCalledWith(userId)
      expect(reply).toContain(transactionReplies[detected])
    },
  )

  it("falls back to Hinglish when no preference and no detected language exist", async () => {
    const reply = await handleIntent(
      {
        intent: "CREATE_TRANSACTION",
        type: "EXPENSE",
        amount: "140",
        merchant: "Swiggy",
        currency: "INR",
        transactionDate: null,
      },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toContain(transactionReplies.HINGLISH)
  })

  it.each(["ENGLISH", "HINDI", "HINGLISH"] as const)(
    "formats /summary with saved %s",
    async (preference) => {
      preferencesService.find.mockResolvedValue(saved(preference))

      const reply = await handleIntent(
        { intent: "GET_SUMMARY", language: "ENGLISH" },
        { userId, message, aiEnabled: true },
      )

      expect(reply).toContain(summaryMarkers[preference])
    },
  )

  it.each(["ENGLISH", "HINDI", "HINGLISH"] as const)(
    "formats a budget reply with saved %s",
    async (preference) => {
      preferencesService.find.mockResolvedValue(saved(preference))

      const reply = await handleIntent(
        { intent: "GET_BUDGET", category: "food", language: "ENGLISH" },
        { userId, message, aiEnabled: true },
      )

      expect(reply).toBe(budgetReplies[preference])
    },
  )

  it.each(["ENGLISH", "HINDI", "HINGLISH"] as const)(
    "formats a transaction confirmation with saved %s",
    async (preference) => {
      preferencesService.find.mockResolvedValue(saved(preference))

      const reply = await handleIntent(
        {
          intent: "CREATE_TRANSACTION",
          type: "EXPENSE",
          amount: "140",
          merchant: "Swiggy",
          currency: "INR",
          transactionDate: null,
          language: "HINGLISH",
        },
        { userId, message, aiEnabled: true },
      )

      expect(reply).toContain(transactionReplies[preference])
    },
  )
})
