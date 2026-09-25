import { beforeEach, describe, expect, it, vi } from "vitest"

import { parseModelIntent } from "../src/modules/ai/ai.service.js"
import { handleIntent } from "../src/modules/telegram/intent.handler.js"
import { recordBankSmsTransaction } from "../src/modules/transaction-input/bank-sms.service.js"
import type { TelegramMessage } from "../src/modules/telegram/telegram.types.js"

const userA = "ac76ac05-412e-423f-8c9e-362df136c86e"
const userB = "b7e1c2d3-4f5a-6789-abcd-ef0123456789"
const shoppingId = "a85c5226-9ac2-4790-b3b4-99d206c7385e"
const foodId = "c1a2b3c4-d5e6-4789-a012-3456789abcde"

const {
  merchantRuleService,
  categoryService,
  preferencesService,
  transactionService,
  pendingActionService,
} = vi.hoisted(() => ({
  merchantRuleService: {
    apply: vi.fn(),
    upsertRule: vi.fn(),
    deleteRule: vi.fn(),
    listRules: vi.fn(),
  },
  categoryService: {
    getCategories: vi.fn(),
    getCategoryBySlug: vi.fn(),
    getCategoryById: vi.fn(),
  },
  preferencesService: {
    find: vi.fn(),
  },
  transactionService: {
    createTransaction: vi.fn(),
    findTelegramByReference: vi.fn(),
    getTransactions: vi.fn(),
    updateTransaction: vi.fn(),
  },
  pendingActionService: {
    save: vi.fn(),
    getActive: vi.fn(),
    clear: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  merchantRuleService,
  categoryService,
  preferencesService,
  transactionService,
  pendingActionService,
  budgetService: {},
  financialService: {},
  recurringTransactionService: {},
}))

const message: TelegramMessage = {
  message_id: 4,
  date: 1_758_000_000,
  text: "remember",
  from: { id: 1, is_bot: false, first_name: "Vaibhav" },
  chat: { id: 1, type: "private" },
}

describe("merchant rule telegram flow", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    preferencesService.find.mockResolvedValue(null)
    categoryService.getCategories.mockResolvedValue([
      { id: shoppingId, name: "Shopping", slug: "shopping" },
      { id: foodId, name: "Food", slug: "food" },
    ])
    categoryService.getCategoryBySlug.mockImplementation(async (slug: string) =>
      slug === "food" ? { id: foodId, name: "Food", slug } : null,
    )
    categoryService.getCategoryById.mockResolvedValue({
      id: shoppingId,
      name: "Shopping",
      slug: "shopping",
    })
    merchantRuleService.upsertRule.mockResolvedValue({
      canonicalMerchant: "Amazon Pay",
      category: { name: "Shopping" },
    })
    merchantRuleService.apply.mockImplementation(async (userId: string, merchant: string | null) => {
      if (userId === userA && merchant === "Swiggy") {
        return { merchant: "Swiggy", categoryId: shoppingId }
      }

      return { merchant, categoryId: null }
    })
    transactionService.findTelegramByReference.mockResolvedValue([])
    transactionService.createTransaction.mockImplementation(async (input) => ({
      ...input,
      amount: { toString: () => input.amount },
      category: { name: "Shopping" },
    }))
    transactionService.getTransactions.mockResolvedValue({
      transactions: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          merchant: "Blinkit",
          amount: { toString: () => "500.00" },
          type: "EXPENSE",
          description: null,
          transactionDate: new Date("2026-09-19T00:00:00.000Z"),
          category: { name: "Groceries" },
        },
      ],
      total: 1,
    })
    transactionService.updateTransaction.mockResolvedValue({
      merchant: "Blinkit",
      amount: { toString: () => "500.00" },
    })
  })

  it("creates a rule from an explicit remember request", async () => {
    preferencesService.find.mockResolvedValue({ language: "ENGLISH" })

    const reply = await handleIntent(
      { intent: "CREATE_MERCHANT_RULE", merchant: "Amazon Pay", category: "Shopping" },
      { userId: userA, message, aiEnabled: true },
    )

    expect(merchantRuleService.upsertRule).toHaveBeenCalledWith({
      userId: userA,
      merchant: "Amazon Pay",
      categoryId: shoppingId,
    })
    expect(reply).toContain("I'll remember Amazon Pay as Shopping.")
  })

  it("does not create a rule for a one-off correction", async () => {
    await handleIntent(
      {
        intent: "UPDATE_TRANSACTION",
        target: { merchant: "Blinkit" },
        changes: { category: "Food" },
      },
      { userId: userA, message, aiEnabled: true },
    )

    expect(merchantRuleService.upsertRule).not.toHaveBeenCalled()
    expect(transactionService.updateTransaction).toHaveBeenCalled()
  })

  it("applies a user rule to a bank SMS and to an AI transaction", async () => {
    await recordBankSmsTransaction({
      userId: userA,
      message,
      parsed: {
        type: "EXPENSE",
        amount: "200.00",
        currency: "INR",
        merchant: "SWIGGY*FOOD",
        transactionDate: null,
        reference: null,
        accountLast4: null,
        rawInput: "Rs.200 debited via UPI to SWIGGY*FOOD",
      },
    })
    await handleIntent(
      {
        intent: "CREATE_TRANSACTION",
        type: "EXPENSE",
        amount: "200",
        merchant: "SWIGGY*FOOD",
        currency: "INR",
        transactionDate: null,
      },
      { userId: userA, message, aiEnabled: true },
    )

    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ userId: userA, merchant: "Swiggy", categoryId: shoppingId }),
    )
    expect(transactionService.createTransaction).toHaveBeenCalledTimes(2)
  })

  it("does not apply user A's rule to user B", async () => {
    await handleIntent(
      {
        intent: "CREATE_TRANSACTION",
        type: "EXPENSE",
        amount: "200",
        merchant: "Swiggy",
        currency: "INR",
        transactionDate: null,
      },
      { userId: userB, message, aiEnabled: true },
    )

    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ userId: userB, categoryId: foodId }),
    )
  })

  it("rejects an unknown category and a malformed rule intent", async () => {
    const reply = await handleIntent(
      { intent: "CREATE_MERCHANT_RULE", merchant: "Amazon Pay", category: "Not A Category" },
      { userId: userA, message, aiEnabled: true },
    )

    expect(reply).toContain("Not A Category")
    expect(merchantRuleService.upsertRule).not.toHaveBeenCalled()
    expect(parseModelIntent("remember this")).toEqual({ intent: "UNKNOWN" })
  })
})
