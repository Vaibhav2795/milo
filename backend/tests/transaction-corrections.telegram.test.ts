import { beforeEach, describe, expect, it, vi } from "vitest"

import { handleIntent } from "../src/modules/telegram/intent.handler.js"
import type { TelegramMessage } from "../src/modules/telegram/telegram.types.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b7e1c2d3-4f5a-6789-abcd-ef0123456789"
const transactionId = "11111111-1111-4111-8111-111111111111"
const foodId = "a85c5226-9ac2-4790-b3b4-99d206c7385e"

const {
  transactionService,
  categoryService,
  preferencesService,
  merchantRuleService,
  recurringTransactionService,
  pendingActionService,
} = vi.hoisted(() => ({
  transactionService: {
    getTransactions: vi.fn(),
    getTransactionById: vi.fn(),
    updateTransaction: vi.fn(),
    deleteTransaction: vi.fn(),
    createTransaction: vi.fn(),
  },
  categoryService: {
    getCategories: vi.fn(),
    getCategoryBySlug: vi.fn(),
    getCategoryById: vi.fn(),
  },
  preferencesService: {
    find: vi.fn(),
  },
  merchantRuleService: {
    apply: vi.fn(async (_userId: string, merchant: string | null) => ({
      merchant,
      categoryId: null,
    })),
    upsertRule: vi.fn(),
    deleteRule: vi.fn(),
    listRules: vi.fn(),
  },
  recurringTransactionService: {
    getRecurringTransactions: vi.fn(),
  },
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
  merchantRuleService,
  recurringTransactionService,
  pendingActionService,
  budgetService: {},
  financialService: {},
}))

const message: TelegramMessage = {
  message_id: 9,
  date: 1_758_000_000,
  text: "change blinkit",
  from: { id: 1, is_bot: false, first_name: "Vaibhav" },
  chat: { id: 1, type: "private" },
}

function txn(overrides: Record<string, unknown> = {}) {
  return {
    id: transactionId,
    userId,
    type: "EXPENSE",
    amount: { toString: () => "500.00" },
    merchant: "Blinkit",
    description: null,
    transactionDate: new Date("2026-09-19T00:00:00.000Z"),
    source: "TELEGRAM",
    sourceMessageId: "42",
    rawInput: "Sent Rs.500.00\nTo Blinkit",
    category: { id: foodId, name: "Groceries" },
    ...overrides,
  }
}

describe("transaction corrections", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    preferencesService.find.mockResolvedValue(null)
    categoryService.getCategories.mockResolvedValue([
      { id: foodId, name: "Food", slug: "food" },
    ])
    categoryService.getCategoryBySlug.mockResolvedValue({ id: foodId, name: "Food", slug: "food" })
    transactionService.getTransactions.mockResolvedValue({ transactions: [txn()], total: 1 })
    transactionService.getTransactionById.mockResolvedValue(txn())
    transactionService.updateTransaction.mockImplementation(async (_userId, _id, input) => ({
      ...txn(),
      ...input,
      amount: { toString: () => input.amount ?? "500.00" },
    }))
    transactionService.deleteTransaction.mockResolvedValue(true)
    transactionService.createTransaction.mockImplementation(async (input) => ({
      ...input,
      amount: { toString: () => input.amount },
    }))
    merchantRuleService.apply.mockImplementation(async (_userId: string, merchant: string | null) => ({
      merchant,
      categoryId: null,
    }))
  })

  it("updates the amount", async () => {
    const reply = await handleIntent(update({ amount: "450" }), context())

    expect(transactionService.updateTransaction).toHaveBeenCalledWith(
      userId,
      transactionId,
      expect.objectContaining({ amount: "450.00" }),
    )
    expect(reply).toContain("₹450")
  })

  it("updates the merchant, category, type, description, and date", async () => {
    await handleIntent(
      update({
        merchant: "Zomato",
        category: "Food",
        type: "INCOME",
        description: "lunch",
        transactionDate: "2026-09-20T00:00:00.000Z",
      }),
      context(),
    )

    expect(transactionService.updateTransaction).toHaveBeenCalledWith(
      userId,
      transactionId,
      expect.objectContaining({
        merchant: "Zomato",
        categoryId: foodId,
        type: "INCOME",
        description: "lunch",
        transactionDate: new Date("2026-09-20T00:00:00.000Z"),
      }),
    )
  })

  it("deletes one matching transaction", async () => {
    preferencesService.find.mockResolvedValue({ language: "ENGLISH" })
    const reply = await handleIntent(
      {
        intent: "DELETE_TRANSACTION",
        target: { merchant: "Blinkit", amount: "500" },
      },
      context(),
    )

    expect(transactionService.deleteTransaction).toHaveBeenCalledWith(userId, transactionId)
    expect(reply).toContain("Deleted the ₹500 Blinkit transaction.")
  })

  it("uses an explicit transaction id and ignores another user's record", async () => {
    transactionService.getTransactionById.mockResolvedValue(null)

    const reply = await handleIntent(
      update({ amount: "450" }, { transactionId, target: {} }),
      context(otherUserId),
    )

    expect(transactionService.getTransactionById).toHaveBeenCalledWith(otherUserId, transactionId)
    expect(transactionService.updateTransaction).not.toHaveBeenCalled()
    expect(reply).toContain("matching transaction")
  })

  it("asks when several transactions match", async () => {
    preferencesService.find.mockResolvedValue({ language: "ENGLISH" })
    transactionService.getTransactions.mockResolvedValue({
      transactions: [txn(), txn({ id: "22222222-2222-4222-8222-222222222222" })],
      total: 2,
    })

    const reply = await handleIntent(update({ amount: "450" }), context())

    expect(reply).toContain("Reply 1 or 2")
    expect(transactionService.updateTransaction).not.toHaveBeenCalled()
  })

  it("reports when nothing matches", async () => {
    transactionService.getTransactions.mockResolvedValue({ transactions: [], total: 0 })

    const reply = await handleIntent(update({ amount: "450" }), context())

    expect(reply).toContain("matching transaction")
  })

  it("rejects an invalid amount and an unknown category", async () => {
    preferencesService.find.mockResolvedValue({ language: "ENGLISH" })
    expect(await handleIntent(update({ amount: "0" }), context())).toContain("not valid")
    expect(
      await handleIntent(update({ category: "Shopping" }), context()),
    ).toContain("Shopping")
    expect(transactionService.updateTransaction).not.toHaveBeenCalled()
  })

  it("does not send source, raw input, or message id to the update", async () => {
    await handleIntent(update({ amount: "450" }), context())

    const changes = transactionService.updateTransaction.mock.calls[0]?.[2]
    expect(changes).not.toHaveProperty("source")
    expect(changes).not.toHaveProperty("rawInput")
    expect(changes).not.toHaveProperty("sourceMessageId")
  })

  it("still creates an AI transaction and still lists recurring payments", async () => {
    await handleIntent(
      {
        intent: "CREATE_TRANSACTION",
        type: "EXPENSE",
        amount: "500",
        merchant: "Blinkit",
        currency: "INR",
        transactionDate: null,
      },
      context(),
    )
    recurringTransactionService.getRecurringTransactions.mockResolvedValue([])
    const reply = await handleIntent({ intent: "GET_RECURRING_TRANSACTIONS" }, context())

    expect(transactionService.createTransaction).toHaveBeenCalled()
    expect(merchantRuleService.upsertRule).not.toHaveBeenCalled()
    expect(reply).toContain("recurring")
  })

  it("uses the saved language", async () => {
    preferencesService.find.mockResolvedValue({ language: "HINGLISH" })

    const reply = await handleIntent(update({ amount: "450" }), context())

    expect(reply).toContain("kar diya")
  })
})

function update(
  changes: Record<string, unknown>,
  extras: Record<string, unknown> = {},
) {
  return {
    intent: "UPDATE_TRANSACTION" as const,
    target: { merchant: "Blinkit" },
    changes,
    ...extras,
  }
}

function context(currentUserId = userId) {
  return { userId: currentUserId, message, aiEnabled: true }
}
