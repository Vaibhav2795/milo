import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { parseModelIntent } from "../src/modules/ai/ai.service.js"
import { handleIntent } from "../src/modules/telegram/intent.handler.js"
import type { TelegramMessage } from "../src/modules/telegram/telegram.types.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b7e1c2d3-4f5a-6789-abcd-ef0123456789"
const rentId = "c1a2b3c4-d5e6-4789-a012-3456789abcde"
const recurringId = "d4e5f6a7-b8c9-4012-8ef0-123456789abc"

const {
  recurringTransactionService,
  categoryService,
  transactionService,
  preferencesService,
  merchantRuleService,
} = vi.hoisted(() => ({
  recurringTransactionService: {
    createRecurringTransaction: vi.fn(),
    getRecurringTransactions: vi.fn(),
    updateRecurringTransaction: vi.fn(),
    deleteRecurringTransaction: vi.fn(),
  },
  categoryService: {
    getCategories: vi.fn(),
    getCategoryBySlug: vi.fn(),
  },
  transactionService: {
    createTransaction: vi.fn(),
  },
  preferencesService: {
    find: vi.fn(),
  },
  merchantRuleService: {
    apply: vi.fn(async (_userId: string, merchant: string | null) => ({
      merchant,
      categoryId: null,
    })),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  recurringTransactionService,
  categoryService,
  transactionService,
  preferencesService,
  merchantRuleService,
  budgetService: {},
  financialService: {},
}))

const message: TelegramMessage = {
  message_id: 11,
  date: 1_758_000_000,
  text: "rent every month",
  from: { id: 1, is_bot: false, first_name: "Vaibhav" },
  chat: { id: 1, type: "private" },
}

function draft(overrides: Record<string, unknown> = {}) {
  return {
    type: "EXPENSE" as const,
    amount: "25000",
    merchant: "Rent",
    category: "Rent",
    frequency: "MONTHLY" as const,
    currency: "INR",
    startDate: null,
    endDate: null,
    nextRunDate: null,
    ...overrides,
  }
}

function saved(overrides: Record<string, unknown> = {}) {
  return {
    id: recurringId,
    userId,
    categoryId: rentId,
    type: "EXPENSE",
    amount: { toString: () => "25000" },
    currency: "INR",
    merchant: "Rent",
    frequency: "MONTHLY",
    nextRunDate: new Date("2026-10-01T00:00:00.000Z"),
    startDate: new Date("2026-10-01T00:00:00.000Z"),
    endDate: null,
    isActive: true,
    category: { id: rentId, name: "Rent" },
    ...overrides,
  }
}

describe("recurring telegram intents", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-24T08:00:00.000Z"))
    preferencesService.find.mockResolvedValue(null)
    categoryService.getCategories.mockResolvedValue([
      { id: rentId, name: "Rent", slug: "rent" },
    ])
    categoryService.getCategoryBySlug.mockImplementation(async (slug: string) =>
      slug === "rent" ? { id: rentId, name: "Rent", slug: "rent" } : null,
    )
    recurringTransactionService.createRecurringTransaction.mockImplementation(
      async (input) => saved({ ...input, amount: { toString: () => String(input.amount) } }),
    )
    recurringTransactionService.getRecurringTransactions.mockResolvedValue([saved()])
    recurringTransactionService.updateRecurringTransaction.mockImplementation(
      async (_userId, _id, input) => saved(input),
    )
    recurringTransactionService.deleteRecurringTransaction.mockResolvedValue(true)
  })

  it.each(["EXPENSE", "INCOME", "TRANSFER"] as const)(
    "creates a recurring %s",
    async (type) => {
      await handleIntent(
        { intent: "CREATE_RECURRING_TRANSACTION", transaction: draft({ type }) },
        { userId, message, aiEnabled: true },
      )

      expect(recurringTransactionService.createRecurringTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ userId, type }),
      )
      expect(transactionService.createTransaction).not.toHaveBeenCalled()
    },
  )

  it.each(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"] as const)(
    "stores %s frequency",
    async (frequency) => {
      await handleIntent(
        { intent: "CREATE_RECURRING_TRANSACTION", transaction: draft({ frequency }) },
        { userId, message, aiEnabled: true },
      )

      expect(recurringTransactionService.createRecurringTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ frequency }),
      )
    },
  )

  it("uses an explicit start date and end date", async () => {
    await handleIntent(
      {
        intent: "CREATE_RECURRING_TRANSACTION",
        transaction: draft({
          startDate: "2026-10-01T00:00:00.000Z",
          endDate: "2027-03-31T00:00:00.000Z",
        }),
      },
      { userId, message, aiEnabled: true },
    )

    expect(recurringTransactionService.createRecurringTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        startDate: new Date("2026-10-01T00:00:00.000Z"),
        nextRunDate: new Date("2026-10-01T00:00:00.000Z"),
        endDate: new Date("2027-03-31T00:00:00.000Z"),
      }),
    )
  })

  it("defaults the start date to today in the user timezone", async () => {
    await handleIntent(
      { intent: "CREATE_RECURRING_TRANSACTION", transaction: draft() },
      { userId, message, aiEnabled: true },
    )

    expect(recurringTransactionService.createRecurringTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        startDate: new Date("2026-09-24T00:00:00.000Z"),
        nextRunDate: new Date("2026-09-24T00:00:00.000Z"),
        endDate: null,
      }),
    )
  })

  it("resolves the category through the existing classifier", async () => {
    await handleIntent(
      {
        intent: "CREATE_RECURRING_TRANSACTION",
        transaction: draft({ category: "house rent", merchant: "Landlord" }),
      },
      { userId, message, aiEnabled: true },
    )

    expect(recurringTransactionService.createRecurringTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: rentId }),
    )
  })

  it("lists active recurring payments", async () => {
    const reply = await handleIntent(
      { intent: "GET_RECURRING_TRANSACTIONS", language: "ENGLISH" },
      { userId, message, aiEnabled: true },
    )

    expect(recurringTransactionService.getRecurringTransactions).toHaveBeenCalledWith({
      userId,
      isActive: true,
    })
    expect(reply).toContain("Your recurring payments:")
    expect(reply).toContain("🏠 Rent — ₹25,000 monthly")
    expect(reply).toContain("Rent — 1 Oct")
  })

  it("says when there are no recurring transactions", async () => {
    recurringTransactionService.getRecurringTransactions.mockResolvedValue([])

    const reply = await handleIntent(
      { intent: "GET_RECURRING_TRANSACTIONS", language: "ENGLISH" },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toBe("You don't have any recurring transactions yet.")
  })

  it("pauses a matching recurring payment", async () => {
    recurringTransactionService.getRecurringTransactions.mockResolvedValue([
      saved({ merchant: "Netflix" }),
    ])
    recurringTransactionService.updateRecurringTransaction.mockResolvedValue(
      saved({ merchant: "Netflix", isActive: false }),
    )

    const paused = await handleIntent(
      {
        intent: "UPDATE_RECURRING_TRANSACTION",
        language: "ENGLISH",
        merchant: "Netflix",
        isActive: false,
        amount: null,
        nextRunDate: null,
      },
      { userId, message, aiEnabled: true },
    )

    expect(paused).toBe("Netflix recurring payment paused.")
    expect(recurringTransactionService.updateRecurringTransaction).toHaveBeenCalledWith(
      userId,
      recurringId,
      { isActive: false },
    )
  })

  it("resumes a paused recurring payment", async () => {
    recurringTransactionService.getRecurringTransactions.mockResolvedValue([
      saved({ merchant: "Netflix", isActive: false }),
    ])
    recurringTransactionService.updateRecurringTransaction.mockResolvedValue(
      saved({ merchant: "Netflix", isActive: true }),
    )

    const reply = await handleIntent(
      {
        intent: "UPDATE_RECURRING_TRANSACTION",
        language: "ENGLISH",
        merchant: "Netflix",
        isActive: true,
        amount: null,
        nextRunDate: null,
      },
      { userId, message, aiEnabled: true },
    )

    expect(recurringTransactionService.getRecurringTransactions).toHaveBeenCalledWith({
      userId,
      isActive: false,
    })
    expect(reply).toBe("Netflix recurring payment resumed.")
  })

  it("updates the recurring amount", async () => {
    recurringTransactionService.getRecurringTransactions.mockResolvedValue([
      saved({ merchant: "Netflix" }),
    ])
    recurringTransactionService.updateRecurringTransaction.mockResolvedValue(
      saved({ merchant: "Netflix", amount: { toString: () => "699" } }),
    )

    const reply = await handleIntent(
      {
        intent: "UPDATE_RECURRING_TRANSACTION",
        language: "ENGLISH",
        merchant: "Netflix",
        isActive: null,
        amount: "699",
        nextRunDate: null,
      },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toBe("Netflix recurring amount updated to ₹699.")
  })

  it("updates the next run date", async () => {
    recurringTransactionService.updateRecurringTransaction.mockResolvedValue(
      saved({ nextRunDate: new Date("2026-10-05T00:00:00.000Z") }),
    )

    const reply = await handleIntent(
      {
        intent: "UPDATE_RECURRING_TRANSACTION",
        language: "ENGLISH",
        merchant: "Rent",
        isActive: null,
        amount: null,
        nextRunDate: "2026-10-05T00:00:00.000Z",
      },
      { userId, message, aiEnabled: true },
    )

    expect(recurringTransactionService.updateRecurringTransaction).toHaveBeenCalledWith(
      userId,
      recurringId,
      { nextRunDate: new Date("2026-10-05T00:00:00.000Z") },
    )
    expect(reply).toBe("Rent next run moved to 5 Oct.")
  })

  it("reports a missing recurring transaction", async () => {
    recurringTransactionService.getRecurringTransactions.mockResolvedValue([])

    const reply = await handleIntent(
      {
        intent: "DELETE_RECURRING_TRANSACTION",
        language: "ENGLISH",
        merchant: "Netflix",
      },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toBe("I couldn't find a recurring transaction for Netflix.")
    expect(recurringTransactionService.deleteRecurringTransaction).not.toHaveBeenCalled()
  })

  it("asks for clarification when several schedules match", async () => {
    recurringTransactionService.getRecurringTransactions.mockResolvedValue([
      saved({ id: "one", merchant: "Netflix" }),
      saved({ id: "two", merchant: "Netflix Premium" }),
    ])

    const reply = await handleIntent(
      {
        intent: "DELETE_RECURRING_TRANSACTION",
        language: "ENGLISH",
        merchant: "Netflix",
      },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toBe(
      "I found multiple recurring payments matching Netflix. Which one do you mean?",
    )
    expect(recurringTransactionService.deleteRecurringTransaction).not.toHaveBeenCalled()
  })

  it("deletes one matching recurring schedule", async () => {
    const reply = await handleIntent(
      {
        intent: "DELETE_RECURRING_TRANSACTION",
        language: "ENGLISH",
        merchant: "Rent",
      },
      { userId, message, aiEnabled: true },
    )

    expect(recurringTransactionService.deleteRecurringTransaction).toHaveBeenCalledWith(
      userId,
      recurringId,
    )
    expect(reply).toBe("Rent recurring payment deleted.")
    expect(transactionService.createTransaction).not.toHaveBeenCalled()
  })

  it("does not read another user's schedules", async () => {
    recurringTransactionService.getRecurringTransactions.mockImplementation(
      async (input: { userId: string }) => (input.userId === userId ? [saved()] : []),
    )

    const reply = await handleIntent(
      {
        intent: "DELETE_RECURRING_TRANSACTION",
        language: "ENGLISH",
        merchant: "Rent",
      },
      { userId: otherUserId, message, aiEnabled: true },
    )

    expect(reply).toBe("I couldn't find a recurring transaction for Rent.")
    expect(recurringTransactionService.getRecurringTransactions).toHaveBeenCalledWith({
      userId: otherUserId,
    })
  })

  it("uses the saved language instead of the detected language", async () => {
    preferencesService.find.mockResolvedValue({
      language: "ENGLISH",
      currency: "INR",
      timezone: "Asia/Kolkata",
    })

    const reply = await handleIntent(
      {
        intent: "GET_RECURRING_TRANSACTIONS",
        language: "HINDI",
      },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toContain("Your recurring payments:")
  })

  it("still creates a normal transaction for a one-off expense", async () => {
    transactionService.createTransaction.mockResolvedValue({
      amount: { toString: () => "450" },
      category: { name: "Food" },
    })
    categoryService.getCategoryBySlug.mockResolvedValue({
      id: "food",
      name: "Food",
      slug: "food",
    })

    await handleIntent(
      {
        intent: "CREATE_TRANSACTION",
        language: "ENGLISH",
        type: "EXPENSE",
        amount: "450",
        merchant: "Swiggy",
        currency: "INR",
        transactionDate: null,
      },
      { userId, message, aiEnabled: true },
    )

    expect(transactionService.createTransaction).toHaveBeenCalled()
    expect(recurringTransactionService.createRecurringTransaction).not.toHaveBeenCalled()
  })

  it("parses a recurring create intent without inventing dates", () => {
    const parsed = parseModelIntent(
      JSON.stringify({
        intent: "CREATE_RECURRING_TRANSACTION",
        language: "ENGLISH",
        transaction: {
          type: "EXPENSE",
          amount: 25000,
          merchant: "Rent",
          category: "Rent",
          frequency: "monthly",
          currency: "inr",
        },
      }),
    )

    expect(parsed).toMatchObject({
      intent: "CREATE_RECURRING_TRANSACTION",
      transaction: {
        amount: "25000",
        frequency: "MONTHLY",
        currency: "INR",
      },
    })
  })
})
