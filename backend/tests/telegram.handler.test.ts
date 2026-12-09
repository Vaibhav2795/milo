import { beforeEach, describe, expect, it, vi } from "vitest"

import { DraftConflictError, DraftNotFoundError } from "../src/modules/assistant/drafts.js"

const { userService } = vi.hoisted(() => ({
  userService: { resolveTelegramUser: vi.fn() },
}))

vi.mock("../src/modules/index.js", () => ({
  userService,
  telegramLinkService: { replyForChallenge: vi.fn() },
  preferencesService: { find: vi.fn().mockResolvedValue({ language: "ENGLISH" }) },
}))

import { TelegramHandler } from "../src/modules/telegram/telegram.handler.js"

const ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d"

const proposed = {
  id: ID,
  kind: "CREATE_TRANSACTION",
  status: "PROPOSED",
  transactionId: null,
  english: "Add salary of 152000",
  undoable: false,
  transaction: { type: "INCOME", amount: "152000", merchant: "Salary", categoryId: "c1", category: "Salary", date: "2026-12-01", note: null },
}

function setup() {
  const client = {
    sendMessage: vi.fn().mockResolvedValue({ message_id: 1 }),
    editMessageText: vi.fn().mockResolvedValue({}),
    answerCallbackQuery: vi.fn().mockResolvedValue({}),
  }
  const repository = {
    createUserMessage: vi.fn().mockResolvedValue({ created: true, message: { id: "m1" } }),
    createAssistantMessage: vi.fn().mockResolvedValue({}),
  }
  const drafts = {
    views: vi.fn(async () => new Map([[ID, proposed]])),
    view: vi.fn(async () => proposed),
    confirm: vi.fn(async () => ({ ...proposed, status: "CONFIRMED", undoable: true })),
    discard: vi.fn(async () => ({ ...proposed, status: "DISCARDED" })),
    undo: vi.fn(async () => ({ ...proposed, status: "UNDONE" })),
  }
  const respond = vi.fn()
  const handler = new TelegramHandler(client as never, repository as never, async () => ({ respond, drafts }) as never, "https://milo.example")
  return { client, repository, drafts, respond, handler }
}

function text(value: string) {
  return { message_id: 9, date: 1_765_000_000, text: value, from: { id: 77, is_bot: false, first_name: "V" }, chat: { id: 55, type: "private" as const } }
}

function tap(data: string) {
  return { id: "q1", data, from: { id: 77, is_bot: false, first_name: "V" }, message: { message_id: 4, chat: { id: 55, type: "private" as const } } }
}

describe("Milo on Telegram", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    userService.resolveTelegramUser.mockResolvedValue({ id: "user-1" })
  })

  it("answers through the same assistant as the web chat, with each card under its own buttons", async () => {
    const { client, respond, handler } = setup()
    respond.mockResolvedValue({ language: "ENGLISH", content: "Is this right?", parts: [{ type: "drafts", draftIds: [ID] }], route: "ai" })

    await handler.handleMessage(text("add salary as 152000"))

    expect(respond).toHaveBeenCalledWith("user-1", expect.objectContaining({ channel: "TELEGRAM", text: "add salary as 152000" }))
    expect(client.sendMessage).toHaveBeenNthCalledWith(1, 55, "Is this right?")
    expect(client.sendMessage).toHaveBeenNthCalledWith(2, 55, expect.stringContaining("+₹1,52,000 · Salary"), [[
      { text: "Save", callback_data: `d:s:${ID}` },
      { text: "Discard", callback_data: `d:x:${ID}` },
    ]])
  })

  it("saves a card when Save is tapped, and offers Undo in its place", async () => {
    const { client, drafts, handler } = setup()

    await handler.handleCallback(tap(`d:s:${ID}`))

    expect(drafts.confirm).toHaveBeenCalledWith("user-1", ID)
    expect(client.editMessageText).toHaveBeenCalledWith(55, 4, expect.stringContaining("✓ Saved"), [[{ text: "Undo", callback_data: `d:u:${ID}` }]])
    expect(client.answerCallbackQuery).toHaveBeenCalledWith("q1", undefined)
  })

  it("confirms the match a which-one button names", async () => {
    const { drafts, handler } = setup()
    drafts.view.mockResolvedValue({ ...proposed, kind: "DELETE_TRANSACTION", candidates: [{ id: "t1" }, { id: "t2" }] } as never)

    await handler.handleCallback(tap(`d:p:${ID}:1`))

    expect(drafts.confirm).toHaveBeenCalledWith("user-1", ID, { choiceId: "t2" })
  })

  it("shows where a card stands when it was already decided elsewhere", async () => {
    const { client, drafts, handler } = setup()
    drafts.discard.mockRejectedValue(new DraftConflictError("CONFIRMED"))
    drafts.view.mockResolvedValue({ ...proposed, status: "CONFIRMED", undoable: true } as never)

    await handler.handleCallback(tap(`d:x:${ID}`))

    expect(client.editMessageText).toHaveBeenCalledWith(55, 4, expect.stringContaining("✓ Saved"), expect.anything())
  })

  it("says so when the card is gone, without editing anything", async () => {
    const { client, drafts, handler } = setup()
    drafts.confirm.mockRejectedValue(new DraftNotFoundError())

    await handler.handleCallback(tap(`d:s:${ID}`))

    expect(client.editMessageText).not.toHaveBeenCalled()
    expect(client.answerCallbackQuery).toHaveBeenCalledWith("q1", "That card isn't there any more.")
  })

  it("changes nothing for someone who hasn't connected Milo", async () => {
    const { client, drafts, handler } = setup()
    userService.resolveTelegramUser.mockResolvedValue(null)

    await handler.handleCallback(tap(`d:s:${ID}`))

    expect(drafts.confirm).not.toHaveBeenCalled()
    expect(client.answerCallbackQuery).toHaveBeenCalledWith("q1", "Connect your Milo account first.")
  })

  it("ignores button data it didn't make", async () => {
    const { client, drafts, handler } = setup()

    await handler.handleCallback(tap("something-else"))

    expect(drafts.confirm).not.toHaveBeenCalled()
    expect(userService.resolveTelegramUser).not.toHaveBeenCalled()
    expect(client.answerCallbackQuery).toHaveBeenCalledWith("q1", undefined)
  })
})
