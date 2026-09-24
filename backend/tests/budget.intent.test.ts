import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { parseModelIntent } from "../src/modules/ai/ai.service.js"
import { handleIntent } from "../src/modules/telegram/intent.handler.js"
import type { TelegramMessage } from "../src/modules/telegram/telegram.types.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const foodId = "a85c5226-9ac2-4790-b3b4-99d206c7385e"

const { budgetService, categoryService, financialService, transactionService } =
  vi.hoisted(() => ({
    budgetService: {
      getBudgets: vi.fn(),
      createBudget: vi.fn(),
      updateBudget: vi.fn(),
    },
    categoryService: {
      getCategories: vi.fn(),
      getCategoryBySlug: vi.fn(),
    },
    financialService: {
      getMonthlySummary: vi.fn(),
      getRecentTransactions: vi.fn(),
      getCategorySummary: vi.fn(),
    },
    transactionService: {
      createTransaction: vi.fn(),
    },
  }))

vi.mock("../src/modules/index.js", () => ({
  budgetService,
  categoryService,
  financialService,
  transactionService,
  preferencesService: {
    find: vi.fn().mockResolvedValue(null),
  },
}))

const message: TelegramMessage = {
  message_id: 7,
  date: 1_758_000_000,
  text: "budget",
  from: { id: 1, is_bot: false, first_name: "Vaibhav" },
  chat: { id: 1, type: "private" },
}

function foodBudget(overrides: Record<string, unknown> = {}) {
  return {
    id: "budget-1",
    category: { id: foodId, name: "Food" },
    amount: "10000",
    currency: "INR",
    period: "MONTHLY",
    spent: "4200",
    remaining: "5800",
    percentage: 42,
    isOverBudget: false,
    ...overrides,
  }
}

describe("budget intents", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-24T08:00:00.000Z"))
    categoryService.getCategories.mockResolvedValue([
      { id: foodId, name: "Food", slug: "food" },
      { id: "shop-1", name: "Shopping", slug: "shopping" },
    ])
    budgetService.getBudgets.mockResolvedValue([foodBudget()])
    financialService.getCategorySummary.mockResolvedValue([
      {
        categoryId: foodId,
        categoryName: "Food",
        icon: null,
        amount: { toString: () => "4200" },
      },
    ])
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    [
      "What's my food budget?",
      { intent: "GET_BUDGET", language: "ENGLISH", category: "food" },
    ],
    [
      "मेरा फूड बजट क्या है?",
      { intent: "GET_BUDGET", language: "HINDI", category: "food" },
    ],
    [
      "food budget kitna bacha hai?",
      { intent: "GET_BUDGET_STATUS", language: "HINGLISH", category: "food" },
    ],
    [
      "How much have I spent on food?",
      { intent: "GET_BUDGET_STATUS", language: "ENGLISH", category: "food" },
    ],
    [
      "Am I over my shopping budget?",
      { intent: "GET_BUDGET_STATUS", language: "ENGLISH", category: "shopping" },
    ],
    [
      "Set my food budget to 10000",
      { intent: "CREATE_BUDGET", language: "ENGLISH", category: "food", amount: "10000" },
    ],
    [
      "Increase my food budget to 15000",
      { intent: "UPDATE_BUDGET", language: "ENGLISH", category: "food", amount: "15000" },
    ],
  ] as const)("parses %s", (_text, intent) => {
    expect(parseModelIntent(JSON.stringify(intent))).toEqual(intent)
  })

  it("returns the category budget", async () => {
    const reply = await handleIntent(
      { intent: "GET_BUDGET", language: "ENGLISH", category: "food" },
      { userId, message, aiEnabled: true },
    )

    expect(budgetService.getBudgets).toHaveBeenCalledWith(userId)
    expect(reply).toBe("Food budget: ₹10,000")
  })

  it("returns spent, remaining, percentage, and over-budget status", async () => {
    const reply = await handleIntent(
      { intent: "GET_BUDGET_STATUS", language: "HINGLISH", category: "food" },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toContain("Food ka budget: ₹10,000")
    expect(reply).toContain("Spent: ₹4,200")
    expect(reply).toContain("Bacha: ₹5,800")
    expect(reply).toContain("Used: 42%")
    expect(reply).toContain("Aap budget ke andar hain.")
  })

  it("replies in Hindi when the budget is over", async () => {
    budgetService.getBudgets.mockResolvedValue([
      foodBudget({ isOverBudget: true, spent: "12000", remaining: "-2000", percentage: 100 }),
    ])

    const reply = await handleIntent(
      { intent: "GET_BUDGET_STATUS", language: "HINDI", category: "food" },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toContain("खर्च: ₹12,000")
    expect(reply).toContain("आप बजट से ऊपर हैं।")
  })

  it("reports spending without requiring a budget", async () => {
    budgetService.getBudgets.mockResolvedValue([])
    financialService.getCategorySummary.mockResolvedValue([
      {
        categoryId: "shop-1",
        categoryName: "Shopping",
        icon: null,
        amount: { toString: () => "2199" },
      },
    ])

    const reply = await handleIntent(
      { intent: "GET_BUDGET_STATUS", language: "ENGLISH", category: "shopping" },
      { userId, message, aiEnabled: true },
    )

    expect(financialService.getCategorySummary).toHaveBeenCalledWith(userId, 2026, 9)
    expect(reply).toBe(
      "You've spent ₹2,199 on Shopping this month.\nYou don't have a Shopping budget yet.",
    )
  })

  it("reports no spending and no budget", async () => {
    budgetService.getBudgets.mockResolvedValue([])
    financialService.getCategorySummary.mockResolvedValue([])

    const reply = await handleIntent(
      { intent: "GET_BUDGET_STATUS", language: "ENGLISH", category: "shopping" },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toBe(
      "You haven't spent anything on Shopping this month.\nYou don't have a Shopping budget yet.",
    )
  })

  it("reports spending without a budget in Hindi and Hinglish", async () => {
    budgetService.getBudgets.mockResolvedValue([])
    financialService.getCategorySummary.mockResolvedValue([
      {
        categoryId: "shop-1",
        categoryName: "Shopping",
        icon: null,
        amount: { toString: () => "2199" },
      },
    ])

    const hindi = await handleIntent(
      { intent: "GET_BUDGET_STATUS", language: "HINDI", category: "shopping" },
      { userId, message, aiEnabled: true },
    )
    const hinglish = await handleIntent(
      { intent: "GET_BUDGET_STATUS", language: "HINGLISH", category: "shopping" },
      { userId, message, aiEnabled: true },
    )

    expect(hindi).toBe(
      "आपने इस महीने Shopping पर ₹2,199 खर्च किए हैं।\nआपका Shopping बजट सेट नहीं है।",
    )
    expect(hinglish).toBe(
      "Aapne is month Shopping pe ₹2,199 kharch kiye hain.\nAapka Shopping budget set nahi hai.",
    )
  })

  it("keeps a within-budget reply at exactly 80%", async () => {
    budgetService.getBudgets.mockResolvedValue([
      foodBudget({ amount: "3000", spent: "2400", remaining: "600", percentage: 80 }),
    ])

    const reply = await handleIntent(
      { intent: "GET_BUDGET_STATUS", language: "ENGLISH", category: "food" },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toBe(
      [
        "Food budget: ₹3,000",
        "Spent: ₹2,400",
        "Remaining: ₹600",
        "Used: 80%",
        "You're within budget.",
      ].join("\n"),
    )
  })

  it("says when the category has no budget", async () => {
    budgetService.getBudgets.mockResolvedValue([])

    const reply = await handleIntent(
      { intent: "GET_BUDGET", language: "ENGLISH", category: "shopping" },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toBe("You don't have a Shopping budget yet.")
    expect(financialService.getCategorySummary).not.toHaveBeenCalled()
  })

  it("creates a monthly budget for the resolved category", async () => {
    budgetService.getBudgets.mockResolvedValue([])
    budgetService.createBudget.mockResolvedValue(foodBudget())

    const reply = await handleIntent(
      { intent: "CREATE_BUDGET", language: "ENGLISH", category: "food", amount: "10000" },
      { userId, message, aiEnabled: true },
    )

    expect(budgetService.createBudget).toHaveBeenCalledWith({
      userId,
      categoryId: foodId,
      amount: "10000",
      currency: "INR",
      period: "MONTHLY",
      startDate: new Date("2026-09-01T00:00:00.000Z"),
      endDate: new Date("2026-09-30T23:59:59.999Z"),
    })
    expect(reply).toBe("Food budget set to ₹10,000.")
  })

  it("updates the existing budget amount", async () => {
    budgetService.updateBudget.mockResolvedValue(foodBudget({ amount: "15000" }))

    const reply = await handleIntent(
      { intent: "UPDATE_BUDGET", language: "HINGLISH", category: "Food", amount: "15000" },
      { userId, message, aiEnabled: true },
    )

    expect(budgetService.updateBudget).toHaveBeenCalledWith(userId, "budget-1", {
      amount: "15000",
    })
    expect(reply).toBe("Food ka budget ₹15,000 update kar diya.")
  })

  it("still parses transaction and summary intents", () => {
    expect(
      parseModelIntent(
        JSON.stringify({
          intent: "CREATE_TRANSACTION",
          language: "ENGLISH",
          type: "EXPENSE",
          amount: "450",
          merchant: "Swiggy",
          currency: "INR",
          transactionDate: null,
        }),
      ).intent,
    ).toBe("CREATE_TRANSACTION")
    expect(
      parseModelIntent(JSON.stringify({ intent: "GET_SUMMARY", language: "HINDI" })).intent,
    ).toBe("GET_SUMMARY")
  })

  it("still loads the monthly summary for the same user", async () => {
    financialService.getMonthlySummary.mockResolvedValue({
      income: { toString: () => "1000" },
      expenses: { toString: () => "200" },
      transfers: { toString: () => "0" },
      netSavings: { toString: () => "800" },
    })

    const reply = await handleIntent(
      { intent: "GET_SUMMARY", language: "ENGLISH" },
      { userId, message, aiEnabled: true },
    )

    expect(financialService.getMonthlySummary).toHaveBeenCalledWith(userId, 2026, 9)
    expect(reply).toContain("Income: ₹1,000")
    expect(transactionService.createTransaction).not.toHaveBeenCalled()
  })
})
