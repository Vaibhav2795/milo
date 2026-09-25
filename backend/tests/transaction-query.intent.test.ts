import { beforeEach, describe, expect, it, vi } from "vitest"

import { parseModelIntent } from "../src/modules/ai/ai.service.js"
import { handleIntent } from "../src/modules/telegram/intent.handler.js"
import { resolveIntent } from "../src/modules/telegram/message.router.js"
import { applyPendingTransactionChoice } from "../src/modules/telegram/transaction-correction.js"
import { resolveQueryDates } from "../src/modules/transactions/transaction-query.dates.js"
import type { TelegramMessage } from "../src/modules/telegram/telegram.types.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const foodId = "49c543cb-4ab0-402f-9b2e-14068b5ec7db"
const now = new Date("2026-09-23T20:00:00.000Z")
const timeZone = "Asia/Kolkata"

const { transactionService, categoryService, preferencesService, pendingActionService } =
  vi.hoisted(() => ({
    transactionService: {
      queryTransactions: vi.fn(),
      createTransaction: vi.fn(),
      updateTransaction: vi.fn(),
      deleteTransaction: vi.fn(),
      getTransactions: vi.fn(),
    },
    categoryService: {
      getCategories: vi.fn(),
      getCategoryBySlug: vi.fn(),
      getCategoryById: vi.fn(),
    },
    preferencesService: { find: vi.fn() },
    pendingActionService: {
      save: vi.fn(),
      getActive: vi.fn(),
      clear: vi.fn(),
    },
  }))

vi.mock("../src/modules/index.js", () => ({
  transactionService,
  categoryService,
  preferencesService,
  pendingActionService,
  budgetService: {},
  financialService: { getRecentTransactions: vi.fn() },
  recurringTransactionService: {},
  merchantRuleService: {
    apply: vi.fn(async (_userId: string, merchant: string | null) => ({
      merchant,
      categoryId: null,
    })),
  },
}))

const message: TelegramMessage = {
  message_id: 1,
  date: 1,
  text: "show transactions",
  from: { id: 1, is_bot: false, first_name: "Vaibhav" },
  chat: { id: 42, type: "private" },
}

function modelJson(fields: Record<string, unknown>) {
  return JSON.stringify({
    intent: "GET_TRANSACTIONS",
    language: "ENGLISH",
    merchant: null,
    category: null,
    type: null,
    dateFrom: null,
    dateTo: null,
    minAmount: null,
    maxAmount: null,
    sortBy: "DATE_DESC",
    limit: null,
    ...fields,
  })
}

describe("GET_TRANSACTIONS parsing", () => {
  it.each([
    ["show my Zomato transactions", { merchant: "Zomato" }],
    ["show my Swiggy transactions", { merchant: "Swiggy" }],
    ["show food transactions", { category: "Food" }],
    ["show my expenses this month", { type: "EXPENSE", dateFrom: "this_month" }],
    ["show transactions above 1000", { minAmount: "1000" }],
    ["show transactions below 500", { maxAmount: "500" }],
    ["show transactions between 500 and 2000", { minAmount: "500", maxAmount: "2000" }],
    ["show latest transactions", { sortBy: "DATE_DESC" }],
    ["show oldest transactions", { sortBy: "DATE_ASC" }],
    ["show biggest transactions", { sortBy: "AMOUNT_DESC" }],
    ["show my income", { type: "INCOME" }],
    ["show transfers", { type: "TRANSFER" }],
    ["show 5 transactions", { limit: 5 }],
  ])("%s", (_phrase, fields) => {
    expect(parseModelIntent(modelJson(fields))).toMatchObject({
      intent: "GET_TRANSACTIONS",
      ...fields,
    })
  })

  it("rejects an invalid sort and an oversized limit", () => {
    expect(parseModelIntent(modelJson({ sortBy: "RANK" })).intent).toBe("UNKNOWN")
    expect(parseModelIntent(modelJson({ limit: 500 })).intent).toBe("UNKNOWN")
    expect(parseModelIntent(modelJson({ minAmount: "-5" })).intent).toBe("UNKNOWN")
    expect(parseModelIntent(modelJson({ type: "PAYMENT" })).intent).toBe("UNKNOWN")
  })
})

describe("query date ranges", () => {
  it("covers today in the user timezone", () => {
    const range = resolveQueryDates({ dateFrom: "today", timeZone, now })

    expect(range.dateFrom?.toISOString()).toBe("2026-09-23T18:30:00.000Z")
    expect(range.dateTo?.toISOString()).toBe("2026-09-24T18:29:59.999Z")
  })

  it("covers yesterday", () => {
    const range = resolveQueryDates({ dateFrom: "yesterday", timeZone, now })

    expect(range.dateFrom?.toISOString()).toBe("2026-09-22T18:30:00.000Z")
    expect(range.dateTo?.toISOString()).toBe("2026-09-23T18:29:59.999Z")
  })

  it("covers this month", () => {
    const range = resolveQueryDates({ dateFrom: "this_month", timeZone, now })

    expect(range.dateFrom?.toISOString()).toBe("2026-08-31T18:30:00.000Z")
    expect(range.dateTo?.toISOString()).toBe("2026-09-30T18:29:59.999Z")
  })

  it("covers last month", () => {
    const range = resolveQueryDates({ dateFrom: "last_month", timeZone, now })

    expect(range.dateFrom?.toISOString()).toBe("2026-07-31T18:30:00.000Z")
    expect(range.dateTo?.toISOString()).toBe("2026-08-31T18:29:59.999Z")
  })

  it("covers the last 7 days", () => {
    const range = resolveQueryDates({ dateFrom: "last_7_days", timeZone, now })

    expect(range.dateFrom?.toISOString()).toBe("2026-09-17T18:30:00.000Z")
    expect(range.dateTo?.toISOString()).toBe("2026-09-24T18:29:59.999Z")
  })

  it("covers an explicit date through the end of that day", () => {
    const range = resolveQueryDates({
      dateFrom: "2026-09-23",
      dateTo: "2026-09-23",
      timeZone,
      now,
    })

    expect(range.dateFrom?.toISOString()).toBe("2026-09-22T18:30:00.000Z")
    expect(range.dateTo?.toISOString()).toBe("2026-09-23T18:29:59.999Z")
  })

  it("covers an explicit month", () => {
    const range = resolveQueryDates({ dateFrom: "2026-09", timeZone, now })

    expect(range.dateFrom?.toISOString()).toBe("2026-08-31T18:30:00.000Z")
    expect(range.dateTo?.toISOString()).toBe("2026-09-30T18:29:59.999Z")
  })
})

describe("GET_TRANSACTIONS handling", () => {
  beforeEach(() => {
    transactionService.queryTransactions.mockReset()
    categoryService.getCategories.mockReset()
    preferencesService.find.mockReset()
    preferencesService.find.mockResolvedValue({
      language: "ENGLISH",
      timezone: timeZone,
    })
    categoryService.getCategories.mockResolvedValue([
      { id: foodId, name: "Food", slug: "food" },
    ])
    transactionService.queryTransactions.mockResolvedValue({
      items: [],
      total: 0,
      limit: 20,
      offset: 0,
      hasMore: false,
    })
  })

  it("resolves a category name to a category id", async () => {
    await handleIntent(
      {
        intent: "GET_TRANSACTIONS",
        category: "Food",
        type: "EXPENSE",
        dateFrom: "this_month",
      },
      { userId, message, aiEnabled: true },
    )

    expect(transactionService.queryTransactions).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        categoryId: foodId,
        type: "EXPENSE",
      }),
    )
  })

  it("does not guess an unknown category", async () => {
    const reply = await handleIntent(
      { intent: "GET_TRANSACTIONS", category: "Spaceships" },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toContain("couldn't find that category")
    expect(transactionService.queryTransactions).not.toHaveBeenCalled()
  })

  it("uses the saved timezone for today", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(now)

    await handleIntent(
      { intent: "GET_TRANSACTIONS", dateFrom: "today" },
      { userId, message, aiEnabled: true },
    )

    expect(transactionService.queryTransactions).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        dateFrom: new Date("2026-09-23T18:30:00.000Z"),
        dateTo: new Date("2026-09-24T18:29:59.999Z"),
      }),
    )
    vi.useRealTimers()
  })

  it("passes structured filters and the user id", async () => {
    await handleIntent(
      {
        intent: "GET_TRANSACTIONS",
        merchant: "zomato",
        minAmount: "1000",
        sortBy: "AMOUNT_DESC",
        limit: 5,
      },
      { userId, message, aiEnabled: true },
    )

    expect(transactionService.queryTransactions).toHaveBeenCalledWith({
      userId,
      merchant: "Zomato",
      minAmount: "1000",
      sortBy: "AMOUNT_DESC",
      limit: 5,
    })
  })

  it("formats matching transactions", async () => {
    transactionService.queryTransactions.mockResolvedValue({
      items: [
        {
          amount: { toString: () => "850.00" },
          merchant: "Zomato",
          transactionDate: new Date("2026-09-23T04:00:00.000Z"),
        },
      ],
      total: 1,
      limit: 20,
      offset: 0,
      hasMore: false,
    })

    const reply = await handleIntent(
      { intent: "GET_TRANSACTIONS", merchant: "Zomato" },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toContain("Zomato transactions")
    expect(reply).toContain("• ₹850 Zomato — 23 Sep")
    expect(reply).toContain("Showing 1 transactions.")
  })

  it("says when nothing matches", async () => {
    const reply = await handleIntent(
      { intent: "GET_TRANSACTIONS", merchant: "Zomato" },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toBe("No Zomato transactions found.")
  })

  it("mentions remaining results", async () => {
    transactionService.queryTransactions.mockResolvedValue({
      items: [
        {
          amount: { toString: () => "100.00" },
          merchant: "Uber",
          transactionDate: new Date("2026-09-23T04:00:00.000Z"),
        },
      ],
      total: 37,
      limit: 20,
      offset: 0,
      hasMore: true,
    })

    const reply = await handleIntent(
      { intent: "GET_TRANSACTIONS" },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toContain("Showing 1 of 37 transactions.")
    expect(reply).toContain("More transactions are available.")
  })

  it("uses the saved language", async () => {
    preferencesService.find.mockResolvedValue({
      language: "HINGLISH",
      timezone: timeZone,
    })

    const reply = await handleIntent(
      { intent: "GET_TRANSACTIONS", merchant: "Blinkit" },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toBe("Blinkit ka koi transaction nahi mila.")
  })
})

describe("GET_TRANSACTIONS regressions", () => {
  it("keeps /transactions off the AI parser", async () => {
    const parseNaturalLanguage = vi.fn()

    await expect(resolveIntent("/transactions", parseNaturalLanguage)).resolves.toEqual({
      intent: "GET_TRANSACTIONS",
    })
    expect(parseNaturalLanguage).not.toHaveBeenCalled()
  })

  it("resolves a pending choice before any new query", async () => {
    pendingActionService.getActive.mockResolvedValue({
      payload: {
        operation: "UPDATE_TRANSACTION",
        changes: { amount: "1220.00" },
        candidateIds: ["11111111-1111-4111-8111-111111111111"],
        candidateDates: ["2026-09-23T00:00:00.000Z"],
      },
    })
    transactionService.updateTransaction.mockResolvedValue({
      merchant: "Zomato",
      amount: { toString: () => "1220.00" },
    })
    const parseNaturalLanguage = vi.fn()

    const reply = await applyPendingTransactionChoice(userId, "42", "4")

    expect(reply).toBeTruthy()
    expect(parseNaturalLanguage).not.toHaveBeenCalled()
    expect(transactionService.queryTransactions).not.toHaveBeenCalled()
  })

  it("clears a pending action on cancel without calling AI", async () => {
    pendingActionService.getActive.mockResolvedValue({
      payload: {
        operation: "UPDATE_TRANSACTION",
        changes: { amount: "1220.00" },
        candidateIds: ["11111111-1111-4111-8111-111111111111"],
        candidateDates: ["2026-09-23T00:00:00.000Z"],
      },
    })
    const parseNaturalLanguage = vi.fn()

    const reply = await applyPendingTransactionChoice(userId, "42", "cancel")

    expect(reply?.toLowerCase()).toContain("cancel")
    expect(parseNaturalLanguage).not.toHaveBeenCalled()
    expect(pendingActionService.clear).toHaveBeenCalled()
  })
})
