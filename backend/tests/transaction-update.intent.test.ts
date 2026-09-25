import { beforeEach, describe, expect, it, vi } from "vitest"

import { parseModelIntent } from "../src/modules/ai/ai.service.js"
import { handleIntent } from "../src/modules/telegram/intent.handler.js"
import { applyPendingTransactionChoice } from "../src/modules/telegram/transaction-correction.js"
import type { RoutedIntent } from "../src/modules/telegram/message.router.js"
import type { TelegramMessage } from "../src/modules/telegram/telegram.types.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const transactionId = "11111111-1111-4111-8111-111111111111"

const { transactionService, categoryService, preferencesService, merchantRuleService, pendingActionService } = vi.hoisted(
  () => ({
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
    preferencesService: { find: vi.fn() },
    merchantRuleService: {
      apply: vi.fn(async (_userId: string, merchant: string | null) => ({
        merchant,
        categoryId: null,
      })),
      upsertRule: vi.fn(),
    },
    pendingActionService: {
      saved: null as null | { userId: string; chatId: string; payload: unknown },
      save: vi.fn(),
      getActive: vi.fn(),
      clear: vi.fn(),
    },
  }),
)

vi.mock("../src/modules/index.js", () => ({
  transactionService,
  categoryService,
  preferencesService,
  merchantRuleService,
  pendingActionService,
  budgetService: {},
  financialService: {},
  recurringTransactionService: {},
}))

const message: TelegramMessage = {
  message_id: 3,
  date: 1_758_000_000,
  text: "change zomato",
  from: { id: 1, is_bot: false, first_name: "Vaibhav" },
  chat: { id: 1, type: "private" },
}

const captured = {
  "Change my Zomato transaction to 1220":
    '{"intent":"UPDATE_TRANSACTION","language":"ENGLISH","target":{"type":null,"amount":null,"merchant":"Zomato","currency":null,"transactionDate":null},"changes":{"type":null,"amount":"1220","merchant":null,"currency":null,"transactionDate":null}}',
  "Update my Zomato transaction to 1220":
    '{"intent":"UPDATE_TRANSACTION","language":"ENGLISH","transactions":[{"type":"EXPENSE","amount":"1220","merchant":"Zomato","currency":"INR","transactionDate":null}]}',
  "Make my Zomato transaction ₹1220":
    '{"intent":"UPDATE_TRANSACTION","language":"ENGLISH","target":{"merchant":"Zomato","amount":null,"type":null,"transactionDate":null},"changes":{"amount":"1220","type":null}}',
  "Change the Zomato transaction to ₹1220":
    '{"intent":"UPDATE_TRANSACTION","language":"ENGLISH","transactionId":null,"target":{"merchant":"Zomato","amount":null,"category":null,"type":null,"description":null,"transactionDate":null,"latest":false},"changes":{"amount":"1220","merchant":null,"category":null,"type":null,"description":null,"transactionDate":null}}',
  "Change Zomato to 1220":
    '{"intent":"UPDATE_TRANSACTION","language":"ENGLISH","transactionId":null,"target":{"merchant":"Zomato","amount":null,"category":null,"type":null,"description":null,"transactionDate":null,"latest":false},"changes":{"amount":"1220","merchant":null,"category":null,"type":null,"description":null,"transactionDate":null}}',
  "Delete my Zomato transaction":
    '{"intent":"DELETE_TRANSACTION","language":"ENGLISH","transactionId":null,"target":{"merchant":"Zomato","amount":null,"category":null,"type":null,"transactionDate":null,"latest":false}}',
}

function expectUpdate(raw: string): RoutedIntent {
  const parsed = parseModelIntent(raw)

  if (parsed.intent !== "UPDATE_TRANSACTION") {
    throw new Error(`expected UPDATE_TRANSACTION, received ${JSON.stringify(parsed)} from ${raw}`)
  }

  return parsed
}

function expectDelete(raw: string): RoutedIntent {
  const parsed = parseModelIntent(raw)

  if (parsed.intent !== "DELETE_TRANSACTION") {
    throw new Error(`expected DELETE_TRANSACTION, received ${JSON.stringify(parsed)} from ${raw}`)
  }

  return parsed
}

describe("Zomato correction intents", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    pendingActionService.saved = null
    pendingActionService.save.mockImplementation(async (input) => {
      pendingActionService.saved = input
    })
    pendingActionService.getActive.mockImplementation(async (currentUserId: string, chatId: string) => {
      const saved = pendingActionService.saved
      if (!saved || saved.userId !== currentUserId || saved.chatId !== chatId) {
        return null
      }
      return { payload: saved.payload, expiresAt: new Date(Date.now() + 60_000) }
    })
    pendingActionService.clear.mockImplementation(async () => {
      pendingActionService.saved = null
    })
    preferencesService.find.mockResolvedValue({ language: "ENGLISH" })
    categoryService.getCategories.mockResolvedValue([])
    categoryService.getCategoryBySlug.mockResolvedValue(null)
    transactionService.getTransactions.mockResolvedValue({
      transactions: [
        {
          id: transactionId,
          userId,
          type: "EXPENSE",
          amount: { toString: () => "500.00" },
          merchant: "Zomato",
          description: null,
          transactionDate: new Date("2026-09-19T00:00:00.000Z"),
          category: { name: "Food" },
        },
      ],
      total: 1,
    })
    transactionService.updateTransaction.mockImplementation(async (_userId, _id, input) => ({
      merchant: "Zomato",
      amount: { toString: () => input.amount },
    }))
    transactionService.deleteTransaction.mockResolvedValue(true)
  })

  it.each(Object.entries(captured))("parses %s", (phrase, raw) => {
    const parsed = parseModelIntent(raw)

    expect(parsed, `${phrase} raw ${raw}`).toMatchObject(
      phrase.startsWith("Delete")
        ? { intent: "DELETE_TRANSACTION", target: { merchant: "Zomato" } }
        : {
            intent: "UPDATE_TRANSACTION",
            target: { merchant: "Zomato" },
            changes: { amount: "1220" },
          },
    )
  })

  it("updates the only Zomato transaction to 1220.00", async () => {
    const parsed = expectUpdate(captured["Change my Zomato transaction to 1220"])
    const reply = await handleIntent(parsed, { userId, message, aiEnabled: true })

    expect(transactionService.updateTransaction).toHaveBeenCalledWith(
      userId,
      transactionId,
      expect.objectContaining({ amount: "1220.00" }),
    )
    expect(reply).toBe("Updated your Zomato transaction to ₹1,220.")
  })

  it("asks when several Zomato transactions match", async () => {
    transactionService.getTransactions.mockResolvedValue({
      transactions: [
        {
          id: transactionId,
          merchant: "Zomato",
          amount: { toString: () => "500.00" },
          type: "EXPENSE",
          description: null,
          transactionDate: new Date("2026-09-19T00:00:00.000Z"),
          category: null,
        },
        {
          id: "22222222-2222-4222-8222-222222222222",
          merchant: "Zomato",
          amount: { toString: () => "800.00" },
          type: "EXPENSE",
          description: null,
          transactionDate: new Date("2026-09-20T00:00:00.000Z"),
          category: null,
        },
      ],
      total: 2,
    })

    const reply = await handleIntent(
      expectUpdate(captured["Change my Zomato transaction to 1220"]),
      { userId, message, aiEnabled: true },
    )

    expect(reply).toContain("Reply 1 or 2")
    expect(reply).toContain("1. ₹500")
    expect(reply).toContain("₹500")
    expect(transactionService.updateTransaction).not.toHaveBeenCalled()
  })

  it("updates the numbered choice the user replies with", async () => {
    transactionService.getTransactions.mockResolvedValue({
      transactions: [
        {
          id: transactionId,
          merchant: "Zomato",
          amount: { toString: () => "850.00" },
          type: "EXPENSE",
          description: null,
          transactionDate: new Date("2026-09-23T00:00:00.000Z"),
          category: null,
        },
        {
          id: "22222222-2222-4222-8222-222222222222",
          merchant: "Zomato",
          amount: { toString: () => "12.00" },
          type: "EXPENSE",
          description: null,
          transactionDate: new Date("2026-09-23T00:00:00.000Z"),
          category: null,
        },
      ],
      total: 2,
    })

    await handleIntent(expectUpdate(captured["Change my Zomato transaction to 1220"]), {
      userId,
      message,
      aiEnabled: true,
    })

    const reply = await applyPendingTransactionChoice(userId, "1", "2")

    expect(transactionService.updateTransaction).toHaveBeenCalledWith(
      userId,
      "22222222-2222-4222-8222-222222222222",
      expect.objectContaining({ amount: "1220.00" }),
    )
    expect(reply).toContain("₹1,220")
  })

  it("accepts a number with extra words", async () => {
    transactionService.getTransactions.mockResolvedValue({
      transactions: [
        {
          id: transactionId,
          merchant: "Zomato",
          amount: { toString: () => "850.00" },
          type: "EXPENSE",
          description: null,
          transactionDate: new Date("2026-09-23T00:00:00.000Z"),
          category: null,
        },
        {
          id: "22222222-2222-4222-8222-222222222222",
          merchant: "Zomato",
          amount: { toString: () => "12.00" },
          type: "EXPENSE",
          description: null,
          transactionDate: new Date("2026-09-23T00:00:00.000Z"),
          category: null,
        },
      ],
      total: 2,
    })

    await handleIntent(expectUpdate(captured["Change my Zomato transaction to 1220"]), {
      userId,
      message,
      aiEnabled: true,
    })

    await applyPendingTransactionChoice(userId, "1", "1 on 23rd sept")

    expect(transactionService.updateTransaction).toHaveBeenCalledWith(
      userId,
      transactionId,
      expect.objectContaining({ amount: "1220.00" }),
    )
  })

  it("says when the user has no Zomato transaction", async () => {
    transactionService.getTransactions.mockResolvedValue({ transactions: [], total: 0 })

    const reply = await handleIntent(
      expectUpdate(captured["Change my Zomato transaction to 1220"]),
      { userId, message, aiEnabled: true },
    )

    expect(reply).toBe("I couldn't find a matching Zomato transaction.")
  })

  it("deletes one Zomato transaction", async () => {
    const reply = await handleIntent(expectDelete(captured["Delete my Zomato transaction"]), {
      userId,
      message,
      aiEnabled: true,
    })

    expect(transactionService.deleteTransaction).toHaveBeenCalledWith(userId, transactionId)
    expect(reply).toContain("Deleted the ₹500 Zomato transaction.")
  })
})
