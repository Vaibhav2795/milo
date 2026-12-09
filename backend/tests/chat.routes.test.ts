import { beforeEach, describe, expect, it, vi } from "vitest"

import { withSessionCookie } from "./with-session.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"

const { webChat, drafts, moreTransactions } = vi.hoisted(() => ({
  moreTransactions: vi.fn(),
  webChat: {
    history: vi.fn(),
    send: vi.fn(),
    sendPhoto: vi.fn(),
    clear: vi.fn(),
  },
  drafts: {
    confirm: vi.fn(),
    discard: vi.fn(),
    undo: vi.fn(),
    changeCategory: vi.fn(),
    rememberCategory: vi.fn(),
    view: vi.fn(),
  },
}))

vi.mock("../src/modules/assistant/assistant.js", () => ({
  Assistant: vi.fn(function () {
    return { drafts, moreTransactions }
  }),
}))

vi.mock("../src/modules/chat/web-chat.service.js", () => ({
  WebChatService: vi.fn(function () {
    return webChat
  }),
}))

vi.mock("../src/modules/assistant/deps.js", () => ({
  createAssistantDeps: vi.fn(async () => ({})),
}))

vi.mock("../src/modules/index.js", () => ({
  transactionService: {},
  financialService: {},
  userService: {},
  categoryService: {},
  budgetService: {},
  telegramUpdateRepository: {},
  chatMessageRepository: {},
  sessionService: {
    resolveAuthenticatedUser: async (token: string) =>
      token === "test-session" ? { id: userId, email: "user@example.com" } : null,
  },
}))

vi.mock("../src/modules/telegram/telegram.webhook.js", () => ({
  telegramWebhook: vi.fn(),
  createTelegramWebhook: vi.fn(),
}))

vi.mock("../src/db/prisma.js", () => ({
  prisma: {},
}))

const { buildApp } = await import("../src/app.js")

const message = (id: string, role: "USER" | "ASSISTANT", content: string) => ({
  id,
  role,
  content,
  createdAt: new Date("2026-12-06T10:00:00.000Z"),
})

describe("web chat routes", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("requires a session", async () => {
    const app = buildApp()
    const response = await app.inject({ method: "POST", url: "/api/chat/messages", payload: { content: "hi" } })
    expect(response.statusCode).toBe(401)
    expect(webChat.send).not.toHaveBeenCalled()
  })

  describe("photos", () => {
    // A real JPEG starts FF D8; pad to look like a photo.
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 1)]).toString("base64")
    const thumb = "data:image/jpeg;base64,/9j/4AAQSkZJRg=="

    it("reads a photo for the signed-in user, with its caption and thumbnail", async () => {
      webChat.sendPhoto.mockResolvedValue({
        conversation: { id: "conv-1", channel: "WEB" },
        userMessage: message("m1", "USER", "lunch"),
        assistantMessage: message("m2", "ASSISTANT", "Here's what I read from your photo. Check it and save."),
      })
      const app = withSessionCookie(buildApp())
      const response = await app.inject({
        method: "POST",
        url: "/api/chat/photo",
        payload: { image: jpeg, mimeType: "image/jpeg", thumb, caption: " lunch " },
      })
      expect(response.statusCode).toBe(200)
      expect(webChat.sendPhoto).toHaveBeenCalledWith(
        userId,
        { photo: { data: expect.any(Buffer), mimeType: "image/jpeg" }, thumb, caption: "lunch" },
        undefined,
      )
    })

    it("turns away what isn't a photo before any model call", async () => {
      const app = withSessionCookie(buildApp())
      const text = Buffer.from("x".repeat(400)).toString("base64")
      const notImage = await app.inject({ method: "POST", url: "/api/chat/photo", payload: { image: text, mimeType: "image/jpeg", thumb } })
      const badType = await app.inject({ method: "POST", url: "/api/chat/photo", payload: { image: jpeg, mimeType: "application/pdf", thumb } })
      const badThumb = await app.inject({ method: "POST", url: "/api/chat/photo", payload: { image: jpeg, mimeType: "image/jpeg", thumb: "https://x" } })
      expect(notImage.statusCode).toBe(415)
      expect(badType.statusCode).toBe(400)
      expect(badThumb.statusCode).toBe(400)
      expect(webChat.sendPhoto).not.toHaveBeenCalled()
    })
  })

  it("rejects empty and oversized messages", async () => {
    const app = withSessionCookie(buildApp())
    const empty = await app.inject({ method: "POST", url: "/api/chat/messages", payload: { content: "   " } })
    const huge = await app.inject({ method: "POST", url: "/api/chat/messages", payload: { content: "x".repeat(2001) } })
    expect(empty.statusCode).toBe(400)
    expect(huge.statusCode).toBe(400)
    expect(webChat.send).not.toHaveBeenCalled()
  })

  it("sends a trimmed message for the signed-in user and returns both messages", async () => {
    webChat.send.mockResolvedValue({
      conversation: { id: "conv-1", channel: "WEB" },
      userMessage: message("m1", "USER", "Spent 450 on Swiggy"),
      assistantMessage: message("m2", "ASSISTANT", "Added ₹450 at Swiggy"),
    })
    const app = withSessionCookie(buildApp())
    const response = await app.inject({
      method: "POST",
      url: "/api/chat/messages",
      payload: { content: "  Spent 450 on Swiggy  ", userId: "someone-else" },
    })
    expect(response.statusCode).toBe(200)
    expect(webChat.send).toHaveBeenCalledWith(userId, "Spent 450 on Swiggy", undefined)
    const body = response.json()
    expect(body.conversation).toEqual({ id: "conv-1", channel: "WEB" })
    expect(body.userMessage.content).toBe("Spent 450 on Swiggy")
    expect(body.assistantMessage.role).toBe("ASSISTANT")
  })

  it("returns a readable error when processing fails", async () => {
    webChat.send.mockRejectedValue(new Error("AI provider down"))
    const app = withSessionCookie(buildApp())
    const response = await app.inject({ method: "POST", url: "/api/chat/messages", payload: { content: "hi" } })
    expect(response.statusCode).toBe(500)
    expect(response.json().error.message).toMatch(/Milo couldn’t answer/)
    expect(response.body).not.toContain("AI provider down")
  })

  it("returns recent history for the signed-in user", async () => {
    webChat.history.mockResolvedValue({
      conversation: { id: "conv-1", channel: "WEB" },
      messages: [message("m1", "USER", "hi"), message("m2", "ASSISTANT", "Hello!")],
    })
    const app = withSessionCookie(buildApp())
    const response = await app.inject({ method: "GET", url: "/api/chat/messages?limit=20" })
    expect(response.statusCode).toBe(200)
    expect(webChat.history).toHaveBeenCalledWith(userId, 20, undefined)
    expect(response.json().messages).toHaveLength(2)
  })

  it("pages back from a message, and rejects a cursor that isn't an id", async () => {
    webChat.history.mockResolvedValue({ conversation: null, messages: [], hasMore: false })
    const app = withSessionCookie(buildApp())
    const before = "0b6f5b8e-3c1a-4f7e-9d2a-6e8c4b2a1f90"
    expect((await app.inject({ method: "GET", url: `/api/chat/messages?limit=30&before=${before}` })).statusCode).toBe(200)
    expect(webChat.history).toHaveBeenCalledWith(userId, 30, before)
    expect((await app.inject({ method: "GET", url: "/api/chat/messages?before=yesterday" })).statusCode).toBe(400)
  })

  it("clears the signed-in user's chat", async () => {
    webChat.clear.mockResolvedValue({ cleared: 12 })
    const app = withSessionCookie(buildApp())
    const response = await app.inject({ method: "DELETE", url: "/api/chat/messages" })
    expect(response.json()).toEqual({ cleared: 12 })
    expect(webChat.clear).toHaveBeenCalledWith(userId)
    expect((await buildApp().inject({ method: "DELETE", url: "/api/chat/messages" })).statusCode).toBe(401)
  })

  it("rejects an out-of-range history limit", async () => {
    const app = withSessionCookie(buildApp())
    const response = await app.inject({ method: "GET", url: "/api/chat/messages?limit=1000" })
    expect(response.statusCode).toBe(400)
  })

  it("passes a client message id through and rejects malformed ones", async () => {
    webChat.send.mockResolvedValue({
      conversation: { id: "conv-1", channel: "WEB" },
      userMessage: message("m1", "USER", "hi"),
      assistantMessage: message("m2", "ASSISTANT", "Hello!"),
    })
    const app = withSessionCookie(buildApp())
    const id = "5b0c8a2e-6f1d-4c3a-9b7e-2d4f6a8c0e1f"
    const ok = await app.inject({ method: "POST", url: "/api/chat/messages", payload: { content: "hi", clientMessageId: id } })
    const bad = await app.inject({ method: "POST", url: "/api/chat/messages", payload: { content: "hi", clientMessageId: "nope" } })
    expect(ok.statusCode).toBe(200)
    expect(webChat.send).toHaveBeenCalledWith(userId, "hi", id)
    expect(bad.statusCode).toBe(400)
  })

  describe("draft cards", () => {
    const draftId = "0b6f5b8e-3c1a-4f7e-9d2a-6e8c4b2a1f90"
    const view = (status: string) => ({ id: draftId, kind: "CREATE_TRANSACTION", status, transactionId: null, english: null })

    it("confirms with the card's edits for the signed-in user", async () => {
      drafts.confirm.mockResolvedValue(view("CONFIRMED"))
      const app = withSessionCookie(buildApp())
      const changes = { amount: "600", merchant: "Zomato", date: "2026-12-06T12:00:00.000Z" }
      const response = await app.inject({
        method: "POST",
        url: `/api/chat/drafts/${draftId}/confirm`,
        payload: { changes },
      })
      expect(response.statusCode).toBe(200)
      expect(drafts.confirm).toHaveBeenCalledWith(userId, draftId, { changes })
      expect(response.json().draft.status).toBe("CONFIRMED")
    })

    it("passes a goal's name and date and the chosen item through", async () => {
      drafts.confirm.mockResolvedValue(view("CONFIRMED"))
      const app = withSessionCookie(buildApp())
      const payload = { changes: { name: "Bike", targetDate: "2027-06-01" }, choiceId: "amazon" }
      const response = await app.inject({ method: "POST", url: `/api/chat/drafts/${draftId}/confirm`, payload })
      expect(response.statusCode).toBe(200)
      expect(drafts.confirm).toHaveBeenCalledWith(userId, draftId, payload)
    })

    it("confirms with no body", async () => {
      drafts.confirm.mockResolvedValue(view("CONFIRMED"))
      const app = withSessionCookie(buildApp())
      const response = await app.inject({ method: "POST", url: `/api/chat/drafts/${draftId}/confirm` })
      expect(response.statusCode).toBe(200)
    })

    it("rejects bad edits and unknown fields", async () => {
      const app = withSessionCookie(buildApp())
      for (const payload of [
        { changes: { amount: "0" } },
        { changes: { amount: "abc" } },
        { changes: { categoryId: "food" } },
        { changes: { userId: "x" } },
        { changes: { name: "  " } },
        { changes: { targetDate: "next june" } },
      ]) {
        const response = await app.inject({ method: "POST", url: `/api/chat/drafts/${draftId}/confirm`, payload })
        expect(response.statusCode).toBe(400)
      }
      expect(drafts.confirm).not.toHaveBeenCalled()
    })

    it("explains a conflict, such as confirming a discarded card", async () => {
      const { DraftConflictError } = await import("../src/modules/assistant/drafts.js")
      drafts.confirm.mockRejectedValue(new DraftConflictError("DISCARDED"))
      const app = withSessionCookie(buildApp())
      const response = await app.inject({ method: "POST", url: `/api/chat/drafts/${draftId}/confirm` })
      expect(response.statusCode).toBe(409)
      expect(response.json().error.message).toBe("This was already discarded.")
    })

    it("asks which one when a card has several matches", async () => {
      const { ChooseOneError } = await import("../src/modules/assistant/drafts.js")
      drafts.confirm.mockRejectedValue(new ChooseOneError())
      const app = withSessionCookie(buildApp())
      const response = await app.inject({ method: "POST", url: `/api/chat/drafts/${draftId}/confirm` })
      expect(response.statusCode).toBe(400)
      expect(response.json().error.code).toBe("CHOOSE_ONE")
    })

    it("changes a saved transaction's category, and remembers it for the merchant", async () => {
      const categoryId = "7d0c7a52-1bd4-4c43-a1a8-9e7f0c3f1b11"
      drafts.changeCategory.mockResolvedValue(view("CONFIRMED"))
      drafts.rememberCategory.mockResolvedValue({ ...view("CONFIRMED"), kind: "SET_RULE" })
      const signedIn = withSessionCookie(buildApp())
      const anonymous = buildApp()

      const moved = await signedIn.inject({ method: "POST", url: `/api/chat/drafts/${draftId}/category`, payload: { categoryId } })
      expect(moved.statusCode).toBe(200)
      expect(drafts.changeCategory).toHaveBeenCalledWith(userId, draftId, categoryId)

      const rule = await signedIn.inject({ method: "POST", url: `/api/chat/drafts/${draftId}/remember-category` })
      expect(rule.json().draft.kind).toBe("SET_RULE")
      expect(drafts.rememberCategory).toHaveBeenCalledWith(userId, draftId)

      drafts.view.mockResolvedValue(view("CONFIRMED"))
      const one = await signedIn.inject({ method: "GET", url: `/api/chat/drafts/${draftId}` })
      expect(one.json().draft.id).toBe(draftId)
      expect(drafts.view).toHaveBeenCalledWith(userId, draftId)

      const bad = await signedIn.inject({ method: "POST", url: `/api/chat/drafts/${draftId}/category`, payload: { categoryId: "food" } })
      expect(bad.statusCode).toBe(400)
      expect((await anonymous.inject({ method: "POST", url: `/api/chat/drafts/${draftId}/category`, payload: { categoryId } })).statusCode).toBe(401)
    })

    it("discards and undoes", async () => {
      drafts.discard.mockResolvedValue(view("DISCARDED"))
      drafts.undo.mockResolvedValue(view("UNDONE"))
      const app = withSessionCookie(buildApp())
      const discard = await app.inject({ method: "POST", url: `/api/chat/drafts/${draftId}/discard` })
      const undo = await app.inject({ method: "POST", url: `/api/chat/drafts/${draftId}/undo` })
      expect(discard.json().draft.status).toBe("DISCARDED")
      expect(undo.json().draft.status).toBe("UNDONE")
      expect(drafts.undo).toHaveBeenCalledWith(userId, draftId)
    })

    it("gives the rest of a transactions list, only the user's own, and checks the filters", async () => {
      moreTransactions.mockResolvedValue({ items: [], total: 12, hasMore: false })
      const signedIn = withSessionCookie(buildApp())
      const query = { type: "EXPENSE", merchant: "chai", dateFrom: "2026-12-01T00:00:00.000Z", sortBy: "DATE_DESC" }

      const more = await signedIn.inject({ method: "POST", url: "/api/chat/transactions/more", payload: { query, offset: 10 } })
      expect(more.statusCode).toBe(200)
      expect(more.json()).toEqual({ items: [], total: 12, hasMore: false })
      expect(moreTransactions).toHaveBeenCalledWith(userId, query, 10)

      // A user id in the filters is refused, not used.
      const sneaky = await signedIn.inject({
        method: "POST",
        url: "/api/chat/transactions/more",
        payload: { query: { ...query, userId: "someone-else" }, offset: 10 },
      })
      expect(sneaky.statusCode).toBe(400)
      expect((await signedIn.inject({ method: "POST", url: "/api/chat/transactions/more", payload: { query, offset: -1 } })).statusCode).toBe(400)
      expect((await buildApp().inject({ method: "POST", url: "/api/chat/transactions/more", payload: { query, offset: 10 } })).statusCode).toBe(401)
    })

    it("404s a malformed id and requires a session", async () => {
      const signedIn = withSessionCookie(buildApp())
      expect((await signedIn.inject({ method: "POST", url: "/api/chat/drafts/nope/undo" })).statusCode).toBe(404)
      const anonymous = buildApp()
      expect((await anonymous.inject({ method: "POST", url: `/api/chat/drafts/${draftId}/undo` })).statusCode).toBe(401)
    })
  })
})
