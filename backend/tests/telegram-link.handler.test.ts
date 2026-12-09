import { describe, expect, it, vi } from "vitest"

const { telegramLinkService, userService } = vi.hoisted(() => ({
  telegramLinkService: {
    replyForChallenge: vi.fn(),
  },
  userService: {
    resolveTelegramUser: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  telegramLinkService,
  userService,
  preferencesService: { find: vi.fn() },
}))

import { TelegramHandler } from "../src/modules/telegram/telegram.handler.js"

describe("Telegram /link handling", () => {
  it("links from the webhook identity and never calls the language model", async () => {
    telegramLinkService.replyForChallenge.mockResolvedValue("Telegram connected to your Milo account.")
    const sendMessage = vi.fn()
    const respond = vi.fn()
    const loadAssistant = vi.fn(async () => ({ respond, drafts: {} }))
    const handler = new TelegramHandler(
      { sendMessage } as never,
      { createUserMessage: vi.fn(), createAssistantMessage: vi.fn() } as never,
      loadAssistant as never,
    )

    await handler.handleMessage({
      message_id: 1,
      date: 1,
      chat: { id: 55, type: "private" },
      from: { id: 123456789, is_bot: false, first_name: "Milo", username: "milo" },
      text: "/link raw-challenge",
    } as never)

    expect(telegramLinkService.replyForChallenge).toHaveBeenCalledWith("raw-challenge", {
      telegramUserId: "123456789",
      telegramUsername: "milo",
      firstName: "Milo",
      lastName: undefined,
    })
    expect(sendMessage).toHaveBeenCalledWith(55, "Telegram connected to your Milo account.")
    expect(respond).not.toHaveBeenCalled()
    expect(userService.resolveTelegramUser).not.toHaveBeenCalled()
  })

  it("rejects /link without a token before any account lookup", async () => {
    const sendMessage = vi.fn()
    const respond = vi.fn()
    const loadAssistant = vi.fn(async () => ({ respond, drafts: {} }))
    const handler = new TelegramHandler(
      { sendMessage } as never,
      { createUserMessage: vi.fn() } as never,
      loadAssistant as never,
    )

    await handler.handleMessage({
      message_id: 2,
      date: 1,
      chat: { id: 55, type: "private" },
      from: { id: 123456789, is_bot: false, first_name: "Milo" },
      text: "/link",
    } as never)

    expect(sendMessage).toHaveBeenCalledWith(55, "That linking code is invalid.")
    expect(telegramLinkService.replyForChallenge).not.toHaveBeenCalled()
    expect(respond).not.toHaveBeenCalled()
  })
})