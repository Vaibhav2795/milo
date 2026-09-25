import { beforeEach, describe, expect, it, vi } from "vitest"

import { AIParser } from "../src/modules/ai/ai.parser.js"
import { AIService } from "../src/modules/ai/ai.service.js"
import type { AIProvider } from "../src/modules/ai/ai.provider.js"
import type { DisambiguationPayload } from "../src/modules/pending-actions/pending-action.types.js"
import { handleIntent } from "../src/modules/telegram/intent.handler.js"
import { applyPendingTransactionChoice } from "../src/modules/telegram/transaction-correction.js"
import { TelegramHandler } from "../src/modules/telegram/telegram.handler.js"
import type { TelegramClient } from "../src/modules/telegram/telegram.client.js"
import type { TelegramMessage } from "../src/modules/telegram/telegram.types.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b7e1c2d3-4f5a-6789-abcd-ef0123456789"
const ids = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333",
]

const { transactionService, categoryService, preferencesService, merchantRuleService, pendingActionService, userService } =
  vi.hoisted(() => ({
    transactionService: {
      getTransactions: vi.fn(),
      getTransactionById: vi.fn(),
      updateTransaction: vi.fn(),
      deleteTransaction: vi.fn(),
      createTransaction: vi.fn(),
      findTelegramByReference: vi.fn(),
    },
    categoryService: {
      getCategories: vi.fn(),
      getCategoryBySlug: vi.fn(),
      getCategoryById: vi.fn(),
    },
    preferencesService: { find: vi.fn() },
    merchantRuleService: {
      apply: vi.fn(async (_userId: string, merchant: string | null) => ({ merchant, categoryId: null })),
    },
    pendingActionService: {
      saved: null as null | { userId: string; chatId: string; payload: DisambiguationPayload },
      save: vi.fn(),
      getActive: vi.fn(),
      clear: vi.fn(),
    },
    userService: { getOrCreateTelegramUser: vi.fn(), updatePreferredLanguage: vi.fn() },
  }))

vi.mock("../src/modules/index.js", () => ({
  transactionService,
  categoryService,
  preferencesService,
  merchantRuleService,
  pendingActionService,
  userService,
  budgetService: {},
  financialService: {},
  recurringTransactionService: {},
}))

const message: TelegramMessage = {
  message_id: 8,
  date: 1_758_000_000,
  text: "change",
  from: { id: 1, is_bot: false, first_name: "Vaibhav" },
  chat: { id: 42, type: "private" },
}

function candidates() {
  return ids.map((id, index) => ({
    id,
    userId,
    type: "EXPENSE" as const,
    amount: { toString: () => (index === 0 ? "850.00" : "12.00") },
    merchant: "Zomato",
    description: null,
    transactionDate: new Date(index === 2 ? "2026-09-19T00:00:00.000Z" : "2026-09-23T00:00:00.000Z"),
    category: { name: "Food" },
  }))
}

describe("transaction disambiguation", () => {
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
    transactionService.getTransactions.mockResolvedValue({ transactions: candidates(), total: 3 })
    transactionService.updateTransaction.mockImplementation(async (_userId, id, input) => ({
      id,
      merchant: "Zomato",
      amount: { toString: () => input.amount },
    }))
    transactionService.deleteTransaction.mockResolvedValue(true)
    userService.getOrCreateTelegramUser.mockResolvedValue({ id: userId })
  })

  it("persists the presented candidate ids in order", async () => {
    const reply = await handleIntent(
      {
        intent: "UPDATE_TRANSACTION",
        target: { merchant: "Zomato" },
        changes: { amount: "1220" },
      },
      { userId, message, aiEnabled: true },
    )

    expect(reply).toContain("Reply 1, 2, or 3")
    expect(pendingActionService.saved?.payload.candidateIds).toEqual(ids)
    expect(transactionService.updateTransaction).not.toHaveBeenCalled()
  })

  it.each([
    ["1", ids[0]],
    ["2", ids[1]],
    ["the first one", ids[0]],
    ["the second one", ids[1]],
  ])("selects %s without searching again", async (text, expectedId) => {
    await handleIntent(
      { intent: "UPDATE_TRANSACTION", target: { merchant: "Zomato" }, changes: { amount: "1220" } },
      { userId, message, aiEnabled: true },
    )
    transactionService.getTransactions.mockClear()

    const reply = await applyPendingTransactionChoice(userId, "42", text)

    expect(transactionService.getTransactions).not.toHaveBeenCalled()
    expect(transactionService.updateTransaction).toHaveBeenCalledWith(
      userId,
      expectedId,
      expect.objectContaining({ amount: "1220.00" }),
    )
    expect(reply).toContain("₹1,220")
    expect(pendingActionService.saved).toBeNull()
  })

  it("keeps the pending action when the number is out of range", async () => {
    await handleIntent(
      { intent: "UPDATE_TRANSACTION", target: { merchant: "Zomato" }, changes: { amount: "1220" } },
      { userId, message, aiEnabled: true },
    )

    const reply = await applyPendingTransactionChoice(userId, "42", "9")

    expect(reply).toContain("1 to 3")
    expect(pendingActionService.saved?.payload.candidateIds).toEqual(ids)
    expect(transactionService.updateTransaction).not.toHaveBeenCalled()
  })

  it("does not update when the extra date conflicts", async () => {
    await handleIntent(
      { intent: "UPDATE_TRANSACTION", target: { merchant: "Zomato" }, changes: { amount: "1220" } },
      { userId, message, aiEnabled: true },
    )

    const reply = await applyPendingTransactionChoice(userId, "42", "1 on 19th sept")

    expect(reply).toContain("didn't update")
    expect(transactionService.updateTransaction).not.toHaveBeenCalled()
    expect(pendingActionService.saved).not.toBeNull()
  })

  it("selects candidate 1 when the date matches", async () => {
    await handleIntent(
      { intent: "UPDATE_TRANSACTION", target: { merchant: "Zomato" }, changes: { amount: "1220" } },
      { userId, message, aiEnabled: true },
    )

    await applyPendingTransactionChoice(userId, "42", "1 on 23rd sept")

    expect(transactionService.updateTransaction).toHaveBeenCalledWith(userId, ids[0], expect.anything())
  })

  it("cancels and clears the pending action", async () => {
    await handleIntent(
      { intent: "UPDATE_TRANSACTION", target: { merchant: "Zomato" }, changes: { amount: "1220" } },
      { userId, message, aiEnabled: true },
    )

    const reply = await applyPendingTransactionChoice(userId, "42", "cancel")

    expect(reply).toContain("Cancelled")
    expect(pendingActionService.saved).toBeNull()
  })

  it("clears a delete after the chosen candidate is removed", async () => {
    await handleIntent(
      { intent: "DELETE_TRANSACTION", target: { merchant: "Zomato" } },
      { userId, message, aiEnabled: true },
    )

    await applyPendingTransactionChoice(userId, "42", "2")

    expect(transactionService.deleteTransaction).toHaveBeenCalledWith(userId, ids[1])
    expect(pendingActionService.saved).toBeNull()
  })

  it("does not apply another user's pending action and does not call AI", async () => {
    await handleIntent(
      { intent: "UPDATE_TRANSACTION", target: { merchant: "Zomato" }, changes: { amount: "1220" } },
      { userId, message, aiEnabled: true },
    )
    const complete = vi.fn()
    const handler = new TelegramHandler(
      { sendMessage: vi.fn() } as unknown as TelegramClient,
      {
        createUserMessage: vi.fn().mockResolvedValue({ created: true }),
        createAssistantMessage: vi.fn(),
      } as never,
      new AIParser(new AIService({ name: "test", complete } as AIProvider)),
    )

    await handler.handleMessage({ ...message, text: "4", message_id: 9 })

    expect(complete).not.toHaveBeenCalled()
    expect(await applyPendingTransactionChoice(otherUserId, "42", "1")).toBeNull()
    expect(transactionService.updateTransaction).not.toHaveBeenCalled()
  })

  it("reports a missing candidate without creating a transaction", async () => {
    await handleIntent(
      { intent: "UPDATE_TRANSACTION", target: { merchant: "Zomato" }, changes: { amount: "1220" } },
      { userId, message, aiEnabled: true },
    )
    transactionService.updateTransaction.mockResolvedValue(null)

    const reply = await applyPendingTransactionChoice(userId, "42", "1")

    expect(reply).toContain("no longer available")
    expect(transactionService.createTransaction).not.toHaveBeenCalled()
  })
})
