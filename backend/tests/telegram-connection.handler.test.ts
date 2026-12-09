import { describe, expect, it, vi } from "vitest"

import { telegramAccountConnectionMessage } from "../src/modules/telegram/telegram-connection.js"

const { userService, transactionService, goalService } = vi.hoisted(() => ({
  userService: {
    resolveTelegramUser: vi.fn(),
  },
  transactionService: {
    createTransaction: vi.fn(),
  },
  goalService: {
    createGoal: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  userService,
  transactionService,
  goalService,
  preferencesService: { find: vi.fn() },
  telegramLinkService: { replyForChallenge: vi.fn() },
}))

import { TelegramHandler } from "../src/modules/telegram/telegram.handler.js"

const connectionMessage = telegramAccountConnectionMessage("http://localhost:3000")

function message(text: string) {
  return {
    message_id: 7,
    date: 1,
    text,
    from: { id: 999, is_bot: false, first_name: "New" },
    chat: { id: 55, type: "private" },
  }
}

describe("unconnected Telegram users", () => {
  it("asks an unknown sender to connect Milo and does not create data or reach the assistant", async () => {
    userService.resolveTelegramUser.mockResolvedValue(null)
    const sendMessage = vi.fn()
    const createUserMessage = vi.fn()
    const respond = vi.fn()
    const loadAssistant = vi.fn(async () => ({ respond, drafts: {} }))
    const handler = new TelegramHandler(
      { sendMessage } as never,
      { createUserMessage, createAssistantMessage: vi.fn() } as never,
      loadAssistant as never,
    )

    await handler.handleMessage(message("spent 500 on Swiggy") as never)

    expect(sendMessage).toHaveBeenCalledWith(55, connectionMessage)
    expect(userService.resolveTelegramUser).toHaveBeenCalledWith({
      telegramUserId: "999",
      firstName: "New",
      lastName: undefined,
      telegramUsername: undefined,
    })
    expect(createUserMessage).not.toHaveBeenCalled()
    expect(transactionService.createTransaction).not.toHaveBeenCalled()
    expect(goalService.createGoal).not.toHaveBeenCalled()
    expect(respond).not.toHaveBeenCalled()
  })

  it("does not create a goal for an unconnected goal request", async () => {
    userService.resolveTelegramUser.mockResolvedValue(null)
    const sendMessage = vi.fn()
    const respond = vi.fn()
    const loadAssistant = vi.fn(async () => ({ respond, drafts: {} }))
    const handler = new TelegramHandler(
      { sendMessage } as never,
      { createUserMessage: vi.fn() } as never,
      loadAssistant as never,
    )

    await handler.handleMessage(message("set my goal to buy a car") as never)

    expect(sendMessage).toHaveBeenCalledWith(55, connectionMessage)
    expect(goalService.createGoal).not.toHaveBeenCalled()
    expect(respond).not.toHaveBeenCalled()
  })
})

describe("telegramAccountConnectionMessage", () => {
  it("includes the Milo web URL as plain text", () => {
    expect(telegramAccountConnectionMessage("https://milo.example")).toContain("🔐 Connect your Milo account")
    expect(telegramAccountConnectionMessage("https://milo.example")).toContain("https://milo.example")
  })
})
