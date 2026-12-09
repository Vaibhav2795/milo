import type { Allowance } from "../src/modules/usage/allowance.service.js"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AIParser } from "../src/modules/ai/ai.parser.js"
import { AIService } from "../src/modules/ai/ai.service.js"
import type { AIProvider } from "../src/modules/ai/ai.provider.js"
import { TelegramHandler } from "../src/modules/telegram/telegram.handler.js"
import type { TelegramClient } from "../src/modules/telegram/telegram.client.js"
import type { TelegramMessage } from "../src/modules/telegram/telegram.types.js"

const { userService, transactionService, financialService, categoryService, preferencesService, merchantRuleService } =
  vi.hoisted(() => ({
  userService: {
    resolveTelegramUser: vi.fn(),
    updatePreferredLanguage: vi.fn(),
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
  preferencesService: {
    find: vi.fn().mockResolvedValue(null),
  },
  merchantRuleService: {
    apply: vi.fn(async (_userId: string, merchant: string | null) => ({
      merchant,
      categoryId: null,
    })),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  userService,
  transactionService,
  financialService,
  categoryService,
  preferencesService,
  merchantRuleService,
  pendingActionService: {
    getActive: vi.fn().mockResolvedValue(null),
    getActiveGoal: vi.fn().mockResolvedValue(null),
    save: vi.fn(),
    clear: vi.fn(),
  },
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

function createHandler(provider: AIProvider | null, allowance: Allowance | null = null) {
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
    allowance,
  )

  return { handler, telegramClient, chatMessageRepository }
}

describe("Telegram AI routing", () => {
  beforeEach(() => {
    userService.resolveTelegramUser.mockReset()
    userService.updatePreferredLanguage.mockReset()
    transactionService.createTransaction.mockReset()
    financialService.getMonthlySummary.mockReset()
    financialService.getRecentTransactions.mockReset()
    categoryService.getCategoryBySlug.mockReset()

    userService.resolveTelegramUser.mockResolvedValue({ id: "user-1" })
    userService.updatePreferredLanguage.mockResolvedValue({ id: "user-1" })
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
    expect(userService.updatePreferredLanguage).not.toHaveBeenCalled()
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
    const { handler, telegramClient } = createHandler({ name: "gemini", complete })

    await handler.handleMessage(makeMessage("spent 450 on Swiggy"))

    expect(complete).toHaveBeenCalledWith(
      expect.objectContaining({
        user: "spent 450 on Swiggy",
      }),
    )
    expect(transactionService.createTransaction).toHaveBeenCalledTimes(1)
    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "EXPENSE",
        amount: "450",
        merchant: "Swiggy",
        categoryId: "category-food",
      }),
    )
    expect(telegramClient.sendMessage).toHaveBeenCalledWith(
      123,
      expect.stringContaining("Swiggy mein add kar diya"),
    )
    expect(userService.updatePreferredLanguage).not.toHaveBeenCalled()
  })

  it("creates two transactions from CREATE_TRANSACTIONS", async () => {
    transactionService.createTransaction
      .mockResolvedValueOnce({
        amount: { toString: () => "50000" },
        category: { name: "Salary" },
      })
      .mockResolvedValueOnce({
        amount: { toString: () => "500" },
        category: { name: "Other" },
      })

    const complete = vi.fn().mockResolvedValue(
      JSON.stringify({
        intent: "CREATE_TRANSACTIONS",
        transactions: [
          {
            type: "INCOME",
            amount: "50000",
            merchant: "Salary",
            currency: "INR",
            transactionDate: null,
          },
          {
            type: "TRANSFER",
            amount: "500",
            merchant: "Mom",
            currency: "INR",
            transactionDate: null,
          },
        ],
      }),
    )
    const { handler, telegramClient } = createHandler({ name: "gemini", complete })
    const message = makeMessage("received 50000 salary and transferred 500 to mom")

    await handler.handleMessage(message)

    expect(transactionService.createTransaction).toHaveBeenCalledTimes(2)
    expect(transactionService.createTransaction).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        type: "INCOME",
        amount: "50000",
        merchant: "Salary",
        source: "TELEGRAM",
        sourceMessageId: "42",
        rawInput: message.text,
        transactionDate: new Date(1_700_000_000 * 1000),
      }),
    )
    expect(transactionService.createTransaction).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        type: "TRANSFER",
        amount: "500",
        merchant: "Mom",
        source: "TELEGRAM",
        sourceMessageId: "42",
        rawInput: message.text,
        transactionDate: new Date(1_700_000_000 * 1000),
      }),
    )
    expect(telegramClient.sendMessage).toHaveBeenCalledWith(
      123,
      [
        "2 transactions add kar diye:",
        "",
        "₹50000 Salary mein add kar diya 💰",
        "₹500 Mom mein add kar diya 💸",
      ].join("\n"),
    )
  })

  it.each([
    ["ENGLISH", "₹500 added to Swiggy 🍔"],
    ["HINDI", "₹500 Swiggy में जोड़ दिया 🍔"],
    ["HINGLISH", "₹500 Swiggy mein add kar diya 🍔"],
  ] as const)(
    "confirms one transaction in %s",
    async (language, confirmation) => {
      transactionService.createTransaction.mockResolvedValue({
        amount: { toString: () => "500" },
        category: { name: "Food" },
      })

      const complete = vi.fn().mockResolvedValue(
        JSON.stringify({
          intent: "CREATE_TRANSACTION",
          language,
          type: "EXPENSE",
          amount: "500",
          merchant: "Swiggy",
          currency: "INR",
          transactionDate: null,
        }),
      )
      const { handler, telegramClient } = createHandler({ name: "gemini", complete })

      await handler.handleMessage(makeMessage("spent 500 on Swiggy"))

      expect(transactionService.createTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "EXPENSE",
          amount: "500",
          merchant: "Swiggy",
          currency: "INR",
          categoryId: "category-food",
          source: "TELEGRAM",
        }),
      )
      expect(telegramClient.sendMessage).toHaveBeenCalledWith(
        123,
        expect.stringContaining(confirmation),
      )
      expect(userService.updatePreferredLanguage).toHaveBeenCalledWith(
        "user-1",
        language,
      )
    },
  )

  it.each([
    [
      "ENGLISH",
      ["Added 2 transactions:", "", "₹500 added to Swiggy 🍔", "₹500 added to Mom 👨‍👩‍👦"],
    ],
    [
      "HINDI",
      [
        "2 लेन-देन जोड़ दिए:",
        "",
        "₹500 Swiggy में जोड़ दिया 🍔",
        "₹500 Mom में जोड़ दिया 👨‍👩‍👦",
      ],
    ],
    [
      "HINGLISH",
      [
        "2 transactions add kar diye:",
        "",
        "₹500 Swiggy mein add kar diya 🍔",
        "₹500 Mom mein add kar diya 👨‍👩‍👦",
      ],
    ],
  ] as const)(
    "confirms multiple transactions in %s",
    async (language, lines) => {
      transactionService.createTransaction
        .mockResolvedValueOnce({
          amount: { toString: () => "500" },
          category: { name: "Food" },
        })
        .mockResolvedValueOnce({
          amount: { toString: () => "500" },
          category: { name: "Family" },
        })

      const complete = vi.fn().mockResolvedValue(
        JSON.stringify({
          intent: "CREATE_TRANSACTIONS",
          language,
          transactions: [
            {
              type: "EXPENSE",
              amount: "500",
              merchant: "Swiggy",
              currency: "INR",
              transactionDate: null,
            },
            {
              type: "TRANSFER",
              amount: "500",
              merchant: "Mom",
              currency: "INR",
              transactionDate: null,
            },
          ],
        }),
      )
      const { handler, telegramClient } = createHandler({ name: "gemini", complete })

      await handler.handleMessage(makeMessage("spent 500 on Swiggy and sent 500 to mom"))

      expect(transactionService.createTransaction).toHaveBeenCalledTimes(2)
      expect(transactionService.createTransaction).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          type: "EXPENSE",
          amount: "500",
          merchant: "Swiggy",
        }),
      )
      expect(transactionService.createTransaction).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          type: "TRANSFER",
          amount: "500",
          merchant: "Mom",
        }),
      )
      expect(telegramClient.sendMessage).toHaveBeenCalledWith(123, lines.join("\n"))
      expect(userService.updatePreferredLanguage).toHaveBeenCalledWith(
        "user-1",
        language,
      )
    },
  )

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
        merchant: "Electricity",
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

  it("stops softly at the free plan's AI limit, and gives a use back when the AI didn't understand", async () => {
    const complete = vi.fn().mockResolvedValue(JSON.stringify({ intent: "UNKNOWN" }))
    const allowance = { take: vi.fn().mockResolvedValue({ ok: true }), giveBack: vi.fn() }
    const { handler, telegramClient } = createHandler({ name: "gemini", complete }, allowance)

    await handler.handleMessage(makeMessage("tell me a joke"))
    expect(allowance.take).toHaveBeenCalledWith("user-1", "ai")
    expect(allowance.giveBack).toHaveBeenCalledWith("user-1", "ai")

    allowance.take.mockResolvedValue({ ok: false, limit: 10 })
    complete.mockClear()
    await handler.handleMessage(makeMessage("spent 450 on Swiggy"))
    expect(complete).not.toHaveBeenCalled()
    expect(telegramClient.sendMessage).toHaveBeenLastCalledWith(123, expect.stringContaining("10 free AI messages"))

    // Commands never count.
    allowance.take.mockClear()
    await handler.handleMessage(makeMessage("/expense 450 Swiggy"))
    expect(allowance.take).not.toHaveBeenCalled()
  })
})
