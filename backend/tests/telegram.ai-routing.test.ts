import { beforeEach, describe, expect, it, vi } from "vitest"

import { AIParser } from "../src/modules/ai/ai.parser.js"
import { AIService } from "../src/modules/ai/ai.service.js"
import type { AIProvider } from "../src/modules/ai/ai.provider.js"
import { TelegramHandler } from "../src/modules/telegram/telegram.handler.js"
import type { TelegramClient } from "../src/modules/telegram/telegram.client.js"
import type { TelegramMessage } from "../src/modules/telegram/telegram.types.js"

const { userService, transactionService, financialService, categoryService } =
  vi.hoisted(() => ({
  userService: {
    getOrCreateTelegramUser: vi.fn(),
  },
  transactionService: {
    createTransaction: vi.fn(),
  },
  financialService: {
    getMonthlySummary: vi.fn(),
    getRecentTransactions: vi.fn(),
  },
  categoryService: {
    getCategoryBySlug: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  userService,
  transactionService,
  financialService,
  categoryService,
}))

function makeMessage(text: string): TelegramMessage {
  return {
    message_id: 42,
    date: 1_700_000_000,
    text,
    from: {
      id: 123,
      is_bot: false,
      first_name: "Vaibhav",
    },
    chat: {
      id: 123,
      type: "private",
    },
  }
}

function createHandler(provider: AIProvider | null) {
  const chatMessageRepository = {
    createUserMessage: vi.fn().mockResolvedValue({
      created: true,
      message: { id: "msg-1" },
    }),
    createAssistantMessage: vi.fn().mockResolvedValue({}),
  }

  const telegramClient = {
    sendMessage: vi.fn().mockResolvedValue({}),
  }

  const handler = new TelegramHandler(
    telegramClient as unknown as TelegramClient,
    chatMessageRepository as never,
    new AIParser(provider ? new AIService(provider) : null),
  )

  return { handler, telegramClient, chatMessageRepository }
}

describe("Telegram AI routing", () => {
  beforeEach(() => {
    userService.getOrCreateTelegramUser.mockReset()
    transactionService.createTransaction.mockReset()
    financialService.getMonthlySummary.mockReset()
    financialService.getRecentTransactions.mockReset()
    categoryService.getCategoryBySlug.mockReset()

    userService.getOrCreateTelegramUser.mockResolvedValue({ id: "user-1" })
    categoryService.getCategoryBySlug.mockImplementation(async (slug: string) => ({
      id: `category-${slug}`,
      name: slug === "food" ? "Food" : slug === "bills" ? "Bills" : "Other",
      slug,
    }))
    transactionService.createTransaction.mockResolvedValue({
      amount: { toString: () => "450" },
      category: { name: "Food" },
    })
  })

  it("keeps /expense 450 Swiggy on the deterministic parser", async () => {
    const complete = vi.fn()
    const { handler } = createHandler({ name: "gemini", complete })

    await handler.handleMessage(makeMessage("/expense 450 Swiggy"))

    expect(complete).not.toHaveBeenCalled()
    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "EXPENSE",
        amount: "450",
        merchant: "Swiggy",
        categoryId: "category-food",
        source: "TELEGRAM",
      }),
    )
  })

  it("keeps a malformed /expense command off the provider", async () => {
    const complete = vi.fn()
    const { handler, telegramClient } = createHandler({ name: "gemini", complete })

    await handler.handleMessage(makeMessage("/expense 450"))

    expect(complete).not.toHaveBeenCalled()
    expect(transactionService.createTransaction).not.toHaveBeenCalled()
    expect(telegramClient.sendMessage).toHaveBeenCalledWith(
      123,
      expect.stringContaining("I didn't recognize that command."),
    )
  })

  it("sends free-form text through the configured provider and creates a transaction", async () => {
    const complete = vi.fn().mockResolvedValue(
      JSON.stringify({
        intent: "CREATE_TRANSACTION",
        type: "EXPENSE",
        amount: "450",
        merchant: "Swiggy",
        currency: "INR",
        transactionDate: null,
      }),
    )
    const { handler } = createHandler({ name: "gemini", complete })

    await handler.handleMessage(makeMessage("spent 450 on Swiggy"))

    expect(complete).toHaveBeenCalledWith(
      expect.objectContaining({
        user: "spent 450 on Swiggy",
      }),
    )
    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "EXPENSE",
        amount: "450",
        merchant: "Swiggy",
        categoryId: "category-food",
      }),
    )
  })

  it("creates the transaction when the model date is invalid", async () => {
    const complete = vi.fn().mockResolvedValue(
      JSON.stringify({
        intent: "CREATE_TRANSACTION",
        type: "EXPENSE",
        amount: "450",
        merchant: "Swiggy",
        currency: "INR",
        transactionDate: "yesterday",
      }),
    )
    const { handler } = createHandler({ name: "gemini", complete })

    await handler.handleMessage(makeMessage("spent 450 on Swiggy"))

    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "EXPENSE",
        amount: "450",
        merchant: "Swiggy",
        transactionDate: new Date(1_700_000_000 * 1000),
      }),
    )
  })

  it("sends other free-form expenses to the provider", async () => {
    const complete = vi.fn().mockResolvedValue(
      JSON.stringify({
        intent: "CREATE_TRANSACTION",
        type: "EXPENSE",
        amount: "850",
        merchant: "Zomato",
        currency: "INR",
        transactionDate: null,
      }),
    )
    const { handler } = createHandler({ name: "gemini", complete })

    await handler.handleMessage(makeMessage("I spent ₹850 at Zomato"))

    expect(complete).toHaveBeenCalledWith(
      expect.objectContaining({ user: "I spent ₹850 at Zomato" }),
    )
    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "EXPENSE",
        amount: "850",
        merchant: "Zomato",
        categoryId: "category-food",
      }),
    )
  })

  it("sends a paid-for expense to the provider", async () => {
    const complete = vi.fn().mockResolvedValue(
      JSON.stringify({
        intent: "CREATE_TRANSACTION",
        type: "EXPENSE",
        amount: "1200",
        merchant: "electricity",
        currency: "INR",
        transactionDate: null,
      }),
    )
    const { handler } = createHandler({ name: "gemini", complete })

    await handler.handleMessage(makeMessage("paid 1200 for electricity"))

    expect(complete).toHaveBeenCalledWith(
      expect.objectContaining({ user: "paid 1200 for electricity" }),
    )
    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "EXPENSE",
        amount: "1200",
        merchant: "electricity",
        categoryId: "category-bills",
      }),
    )
  })

  it("uses the AI fallback when the model returns UNKNOWN", async () => {
    const complete = vi.fn().mockResolvedValue(
      JSON.stringify({ intent: "UNKNOWN" }),
    )
    const { handler, telegramClient } = createHandler({ name: "gemini", complete })

    await handler.handleMessage(makeMessage("tell me a joke"))

    expect(complete).toHaveBeenCalled()
    expect(transactionService.createTransaction).not.toHaveBeenCalled()
    expect(telegramClient.sendMessage).toHaveBeenCalledWith(
      123,
      expect.stringContaining("I didn't understand that."),
    )
  })

  it("keeps the AI-disabled fallback for free-form text", async () => {
    const { handler, telegramClient } = createHandler(null)

    await handler.handleMessage(makeMessage("spent 450 on Swiggy"))

    expect(transactionService.createTransaction).not.toHaveBeenCalled()
    expect(telegramClient.sendMessage).toHaveBeenCalledWith(
      123,
      expect.stringContaining("AI understanding isn't enabled yet."),
    )
  })

  it("survives a provider failure with a safe reply", async () => {
    const complete = vi.fn().mockRejectedValue(
      new Error("gemini request failed with status 500"),
    )
    const { handler, telegramClient } = createHandler({ name: "gemini", complete })
    const error = vi.spyOn(console, "error").mockImplementation(() => {})

    await expect(
      handler.handleMessage(makeMessage("spent 450 on Swiggy")),
    ).resolves.toBeUndefined()

    expect(transactionService.createTransaction).not.toHaveBeenCalled()
    expect(telegramClient.sendMessage).toHaveBeenCalledWith(
      123,
      expect.stringContaining("I didn't understand that."),
    )

    const logged = error.mock.calls.flat().join(" ")
    expect(logged).not.toMatch(/test-gemini-key|AIza|AQ\./)
    error.mockRestore()
  })
})
