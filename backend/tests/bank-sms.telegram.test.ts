import { beforeEach, describe, expect, it, vi } from "vitest"

import { AIParser } from "../src/modules/ai/ai.parser.js"
import { AIService } from "../src/modules/ai/ai.service.js"
import type { AIProvider } from "../src/modules/ai/ai.provider.js"
import { recordBankSmsTransaction } from "../src/modules/transaction-input/bank-sms.service.js"
import { parseBankTransaction } from "../src/modules/transaction-input/bank-sms.parser.js"
import { TelegramHandler } from "../src/modules/telegram/telegram.handler.js"
import type { TelegramClient } from "../src/modules/telegram/telegram.client.js"
import type { TelegramMessage } from "../src/modules/telegram/telegram.types.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b7e1c2d3-4f5a-6789-abcd-ef0123456789"

const { userService, transactionService, categoryService, preferencesService, merchantRuleService } = vi.hoisted(
  () => ({
    userService: {
      getOrCreateTelegramUser: vi.fn(),
      updatePreferredLanguage: vi.fn(),
    },
    transactionService: {
      createTransaction: vi.fn(),
      findTelegramByReference: vi.fn(),
    },
    categoryService: {
      getCategoryBySlug: vi.fn(),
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
  }),
)

vi.mock("../src/modules/index.js", () => ({
  userService,
  transactionService,
  categoryService,
  preferencesService,
  merchantRuleService,
  pendingActionService: {
    getActive: vi.fn().mockResolvedValue(null),
    getActiveGoal: vi.fn().mockResolvedValue(null),
    save: vi.fn(),
    clear: vi.fn(),
  },
  financialService: {},
  budgetService: {},
}))

const bankSms = `Sent Rs.500.00
From HDFC Bank A/C *1111
To Blinkit
On 19/09/26
Ref 129873929712
Not You?
Call 18002586161/SMS BLOCK UPI to 7308080808`

function makeMessage(text: string, messageId = 42): TelegramMessage {
  return {
    message_id: messageId,
    date: 1_758_691_200,
    text,
    from: { id: 123, is_bot: false, first_name: "Vaibhav" },
    chat: { id: 123, type: "private" },
  }
}

function createHandler(provider: AIProvider | null) {
  const chatMessageRepository = {
    createUserMessage: vi.fn().mockResolvedValue({ created: true, message: { id: "msg-1" } }),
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

describe("bank SMS telegram flow", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    userService.getOrCreateTelegramUser.mockResolvedValue({ id: userId })
    preferencesService.find.mockResolvedValue(null)
    categoryService.getCategoryBySlug.mockImplementation(async (slug: string) => ({
      id: `cat-${slug}`,
      name: slug === "groceries" ? "Groceries & Household" : slug,
      slug,
    }))
    transactionService.findTelegramByReference.mockResolvedValue([])
    transactionService.createTransaction.mockImplementation(async (input) => ({
      ...input,
      amount: { toString: () => input.amount },
      category: { name: "Groceries & Household" },
    }))
  })

  it("creates an expense from a bank SMS and skips AI", async () => {
    const complete = vi.fn()
    const { handler, telegramClient } = createHandler({ name: "test", complete })

    await handler.handleMessage(makeMessage(bankSms))

    expect(complete).not.toHaveBeenCalled()
    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        type: "EXPENSE",
        amount: "500.00",
        currency: "INR",
        merchant: "Blinkit",
        categoryId: "cat-groceries",
        source: "TELEGRAM",
        sourceMessageId: "42",
        rawInput: bankSms,
        transactionDate: new Date("2026-09-19T00:00:00.000Z"),
      }),
    )
    expect(telegramClient.sendMessage).toHaveBeenCalledWith(
      123,
      expect.stringContaining("Blinkit mein add kar diya"),
    )
    expect(telegramClient.sendMessage.mock.calls[0]?.[1]).toContain("Groceries & Household")
    expect(telegramClient.sendMessage.mock.calls[0]?.[1]).toContain("19 Sep")
    expect(telegramClient.sendMessage.mock.calls[0]?.[1]).not.toContain("24 Sep")
  })

  it("creates income from a credited SMS", async () => {
    const { handler } = createHandler(null)
    const text = ["Credited Rs.1000", "From Salary", "Account *2222", "Ref 555"].join("\n")

    await handler.handleMessage(makeMessage(text))

    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ type: "INCOME", merchant: "Salary" }),
    )
  })

  it("uses the saved language for the confirmation", async () => {
    preferencesService.find.mockResolvedValue({
      language: "ENGLISH",
      currency: "INR",
      timezone: "Asia/Kolkata",
    })
    const { handler, telegramClient } = createHandler(null)

    await handler.handleMessage(makeMessage(bankSms))

    expect(telegramClient.sendMessage.mock.calls[0]?.[1]).toContain("added for Blinkit")
  })

  it("does not create a second transaction for the same Telegram update", async () => {
    const { handler, chatMessageRepository } = createHandler(null)

    await handler.handleMessage(makeMessage(bankSms, 42))
    chatMessageRepository.createUserMessage.mockResolvedValue({ created: false, message: {} })
    await handler.handleMessage(makeMessage(bankSms, 42))

    expect(transactionService.createTransaction).toHaveBeenCalledTimes(1)
  })

  it("does not create another transaction when the same reference is forwarded again", async () => {
    const { handler, telegramClient } = createHandler(null)

    await handler.handleMessage(makeMessage(bankSms, 42))
    transactionService.findTelegramByReference.mockResolvedValue([{ rawInput: bankSms }])
    await handler.handleMessage(makeMessage(bankSms, 99))

    expect(transactionService.createTransaction).toHaveBeenCalledTimes(1)
    expect(telegramClient.sendMessage.mock.calls[1]?.[1]).toBe(
      "Yeh transaction pehle se record ho chuka hai.",
    )
  })

  it("allows the same reference for a different user", async () => {
    userService.getOrCreateTelegramUser.mockResolvedValue({ id: otherUserId })
    const { handler } = createHandler(null)

    await handler.handleMessage(makeMessage(bankSms, 7))

    expect(transactionService.findTelegramByReference).toHaveBeenCalledWith(
      otherUserId,
      "129873929712",
    )
    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ userId: otherUserId }),
    )
  })

  it("creates separate transactions for different references", async () => {
    const { handler } = createHandler(null)
    const second = bankSms.replace("129873929712", "888888888888")

    await handler.handleMessage(makeMessage(bankSms, 1))
    await handler.handleMessage(makeMessage(second, 2))

    expect(transactionService.createTransaction).toHaveBeenCalledTimes(2)
  })

  it("does not deduplicate bank transactions that have no reference", async () => {
    const parsed = parseBankTransaction(bankSms)

    expect(parsed).not.toBeNull()

    const withoutReference = { ...parsed!, reference: null }
    const message = makeMessage(bankSms)

    await recordBankSmsTransaction({ userId, message, parsed: withoutReference })
    await recordBankSmsTransaction({ userId, message, parsed: withoutReference })

    expect(transactionService.findTelegramByReference).not.toHaveBeenCalled()
    expect(transactionService.createTransaction).toHaveBeenCalledTimes(2)
  })

  it("does not create a transaction when the category is missing", async () => {
    categoryService.getCategoryBySlug.mockResolvedValue(null)
    const { handler, telegramClient } = createHandler(null)

    await handler.handleMessage(makeMessage(bankSms))

    expect(transactionService.createTransaction).not.toHaveBeenCalled()
    expect(telegramClient.sendMessage.mock.calls[0]?.[1]).toContain("category nahi mili")
  })

  it("does not confirm success when creation fails", async () => {
    transactionService.createTransaction.mockRejectedValue(new Error("db down"))
    const { handler, telegramClient } = createHandler(null)

    await handler.handleMessage(makeMessage(bankSms))

    const reply = telegramClient.sendMessage.mock.calls[0]?.[1] as string
    expect(reply).toBe("Transaction record nahi ho paya. Dobara try karein.")
    expect(reply).not.toContain("add kar diya")
  })

  it("stores the normalized merchant and keeps the original SMS", async () => {
    const { handler, telegramClient } = createHandler(null)
    const text = "Rs.500 debited via UPI to BLINKIT INTERNET PVT LTD. UPI Ref No 614657600111"

    await handler.handleMessage(makeMessage(text))

    expect(categoryService.getCategoryBySlug).toHaveBeenCalledWith("groceries")
    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        merchant: "Blinkit",
        categoryId: "cat-groceries",
        rawInput: text,
      }),
    )
    expect(telegramClient.sendMessage.mock.calls[0]?.[1]).toContain("Blinkit")
    expect(telegramClient.sendMessage.mock.calls[0]?.[1]).not.toContain(
      "BLINKIT INTERNET PVT LTD",
    )
  })

  it("classifies a normalized Swiggy merchant as food", async () => {
    const { handler } = createHandler(null)

    await handler.handleMessage(
      makeMessage("Rs.200 debited via UPI to SWIGGY*FOOD. UPI Ref No 777777777777"),
    )

    expect(categoryService.getCategoryBySlug).toHaveBeenCalledWith("food")
    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        merchant: "Swiggy",
        categoryId: "cat-food",
      }),
    )
  })

  it("records a generic UPI SMS without calling AI", async () => {
    const complete = vi.fn()
    const { handler } = createHandler({ name: "test", complete })

    await handler.handleMessage(
      makeMessage("UPI payment of Rs.500 to Blinkit. UPI Ref No 614657600111"),
    )

    expect(complete).not.toHaveBeenCalled()
    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "EXPENSE",
        amount: "500.00",
        merchant: "Blinkit",
        categoryId: "cat-groceries",
      }),
    )
  })

  it("does not record an ICICI credit-card payment", async () => {
    const complete = vi.fn().mockResolvedValue(
      JSON.stringify({
        intent: "CREATE_TRANSACTION",
        language: "ENGLISH",
        type: "INCOME",
        amount: "81177.00",
        merchant: "ICICI",
        currency: "INR",
        transactionDate: null,
      }),
    )
    const { handler, telegramClient } = createHandler({ name: "test", complete })

    await handler.handleMessage(
      makeMessage(
        "Payment of Rs 81,177.00 has been received on your ICICI Bank Credit Card through Bharat Bill Payment System on 29-APR-25.",
      ),
    )

    expect(complete).not.toHaveBeenCalled()
    expect(transactionService.createTransaction).not.toHaveBeenCalled()
    expect(telegramClient.sendMessage).toHaveBeenCalledWith(
      123,
      expect.stringContaining("credit card bill payment"),
    )
  })

  it("explains an ignored credit-card payment in the saved language", async () => {
    preferencesService.find.mockResolvedValue({ language: "ENGLISH" })
    const complete = vi.fn()
    const { handler, telegramClient } = createHandler({ name: "test", complete })

    await handler.handleMessage(
      makeMessage(
        "Payment of Rs 81,177.00 has been received on your ICICI Bank Credit Card through Bharat Bill Payment System on 29-APR-25.",
      ),
    )

    expect(complete).not.toHaveBeenCalled()
    expect(transactionService.createTransaction).not.toHaveBeenCalled()
    expect(telegramClient.sendMessage).toHaveBeenCalledWith(
      123,
      "This looks like a credit-card bill payment, so I didn't record it as income.",
    )
  })

  it("still sends ordinary expense text to the AI", async () => {
    const complete = vi.fn().mockResolvedValue(
      JSON.stringify({
        intent: "CREATE_TRANSACTION",
        language: "ENGLISH",
        type: "EXPENSE",
        amount: "500",
        merchant: "Blinkit",
        currency: "INR",
        transactionDate: null,
      }),
    )
    categoryService.getCategoryBySlug.mockResolvedValue({
      id: "cat-groceries",
      name: "Groceries & Household",
      slug: "groceries",
    })
    const { handler } = createHandler({ name: "test", complete })

    await handler.handleMessage(makeMessage("spent 500 on Blinkit"))

    expect(complete).toHaveBeenCalled()
  })
})
