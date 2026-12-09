import { describe, expect, it, vi } from "vitest"

import { ChatMessageRepository } from "../src/modules/telegram/chat-message.repository.js"
import { TelegramHandler } from "../src/modules/telegram/telegram.handler.js"
import type { TelegramClient } from "../src/modules/telegram/telegram.client.js"

const { userService, transactionService, financialService, categoryService, preferencesService, merchantRuleService } =
  vi.hoisted(() => ({
  userService: {
    resolveTelegramUser: vi.fn(),
  },
  transactionService: {
    createTransaction: vi.fn(),
  },
  financialService: {
    getMonthlySummary: vi.fn(),
    getRecentTransactions: vi.fn(),
  },
  categoryService: {
    getCategoryBySlug: vi.fn().mockResolvedValue({
      id: "category-food",
      name: "Food",
      slug: "food",
    }),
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

function makeMessage(overrides: Record<string, unknown> = {}) {
  return {
    message_id: 42,
    date: 1_700_000_000,
    text: "/expense 450 Swiggy",
    from: {
      id: 123,
      is_bot: false,
      first_name: "Vaibhav",
    },
    chat: {
      id: 123,
      type: "private" as const,
    },
    ...overrides,
  }
}

describe("ChatMessage idempotency", () => {
  it("returns created:false when (source, externalMessageId) already exists", async () => {
    const existing = {
      id: "msg-1",
      userId: "user-1",
      source: "TELEGRAM",
      externalMessageId: "42",
      role: "USER",
      content: "/expense 450 Swiggy",
      createdAt: new Date(),
    }

    const prisma = {
      chatMessage: {
        create: vi.fn().mockRejectedValue({ code: "P2002" }),
        findUnique: vi.fn().mockResolvedValue(existing),
      },
    }

    const repository = new ChatMessageRepository(prisma as never)
    const result = await repository.createUserMessage({
      userId: "user-1",
      externalMessageId: "42",
      content: "/expense 450 Swiggy",
    })

    expect(result.created).toBe(false)
    expect(result.message).toEqual(existing)
  })

  it("skips command processing when the user message is a duplicate", async () => {
    userService.resolveTelegramUser.mockResolvedValue({
      id: "user-1",
    })

    const chatMessageRepository = {
      createUserMessage: vi.fn().mockResolvedValue({
        created: false,
        message: { id: "msg-1" },
      }),
      createAssistantMessage: vi.fn(),
    }

    const telegramClient = {
      sendMessage: vi.fn(),
    }

    const respond = vi.fn()
    const handler = new TelegramHandler(
      telegramClient as unknown as TelegramClient,
      chatMessageRepository as never,
      async () => ({ respond, drafts: {} }) as never,
    )

    await handler.handleMessage(makeMessage())

    expect(respond).not.toHaveBeenCalled()
    expect(chatMessageRepository.createAssistantMessage).not.toHaveBeenCalled()
    expect(telegramClient.sendMessage).not.toHaveBeenCalled()
  })

  it("answers a new message through the shared assistant, and stores the reply with its cards", async () => {
    userService.resolveTelegramUser.mockResolvedValue({ id: "user-1" })

    const chatMessageRepository = {
      createUserMessage: vi.fn().mockResolvedValue({ created: true, message: { id: "msg-1" } }),
      createAssistantMessage: vi.fn().mockResolvedValue({}),
    }
    const telegramClient = { sendMessage: vi.fn().mockResolvedValue({}) }
    const respond = vi.fn().mockResolvedValue({ language: "ENGLISH", content: "₹450 added to Swiggy", parts: [], route: "command" })

    const handler = new TelegramHandler(
      telegramClient as unknown as TelegramClient,
      chatMessageRepository as never,
      async () => ({ respond, drafts: { views: vi.fn() } }) as never,
    )

    await handler.handleMessage(makeMessage())

    expect(respond).toHaveBeenCalledWith("user-1", expect.objectContaining({ channel: "TELEGRAM", text: "/expense 450 Swiggy" }))
    expect(chatMessageRepository.createAssistantMessage).toHaveBeenCalledWith({
      userId: "user-1",
      content: "₹450 added to Swiggy",
      language: "ENGLISH",
      parts: [],
    })
    expect(telegramClient.sendMessage).toHaveBeenCalledWith(123, "₹450 added to Swiggy")
  })
})
