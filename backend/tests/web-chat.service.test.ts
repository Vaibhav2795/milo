import { describe, expect, it, vi } from "vitest"

vi.mock("../src/modules/index.js", () => ({}))

const { WebChatService } = await import("../src/modules/chat/web-chat.service.js")

function fakePrisma(existingConversation: { id: string } | null) {
  let n = 0
  return {
    conversation: {
      findFirst: vi.fn().mockResolvedValue(existingConversation),
      create: vi.fn().mockResolvedValue({ id: "conv-new" }),
      update: vi.fn().mockResolvedValue({}),
    },
    chatMessage: {
      create: vi.fn(async ({ data }: { data: { role: string; content: string } }) => ({
        id: `msg-${++n}`,
        role: data.role,
        content: data.content,
        createdAt: new Date("2026-12-06T10:00:00.000Z"),
      })),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn().mockResolvedValue([
        { id: "b", role: "ASSISTANT", content: "second", createdAt: new Date() },
        { id: "a", role: "USER", content: "first", createdAt: new Date() },
      ]),
    },
  }
}

/** The old tests drove a `process(input) => text` function; adapt it to the assistant. */
function assistantWith(process: (input: { userId: string; message: unknown }) => unknown) {
  return {
    respond: async (userId: string, message: unknown) => ({
      language: "ENGLISH",
      content: String(await process({ userId, message })),
      parts: [],
      route: "quick",
    }),
    drafts: { views: async () => new Map() },
  } as never
}

describe("WebChatService", () => {
  it("creates the user's web conversation on first message and stores both sides", async () => {
    const prisma = fakePrisma(null)
    const process = vi.fn().mockResolvedValue("Added ₹450 at Swiggy")
    const service = new WebChatService(prisma as never, assistantWith(process))

    const result = await service.send("user-1", "Spent 450 on Swiggy")

    expect(prisma.conversation.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: { userId: "user-1", channel: "WEB" } }),
    )
    expect(process).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        message: expect.objectContaining({
          channel: "WEB",
          chatKey: "web:conv-new",
          messageId: "msg-1",
          text: "Spent 450 on Swiggy",
        }),
      }),
    )
    const stored = prisma.chatMessage.create.mock.calls.map(([arg]) => arg.data)
    expect(stored).toEqual([
      expect.objectContaining({ role: "USER", source: "WEB", conversationId: "conv-new" }),
      expect.objectContaining({ role: "ASSISTANT", source: "WEB", content: "Added ₹450 at Swiggy" }),
    ])
    expect(result.conversation).toEqual({ id: "conv-new", channel: "WEB" })
    expect(result.assistantMessage.content).toBe("Added ₹450 at Swiggy")
  })

  it("reuses the existing conversation", async () => {
    const prisma = fakePrisma({ id: "conv-1" })
    const service = new WebChatService(prisma as never, assistantWith(vi.fn().mockResolvedValue("ok")))
    await service.send("user-1", "hi")
    expect(prisma.conversation.create).not.toHaveBeenCalled()
  })

  it("returns history oldest first, scoped to the user", async () => {
    const prisma = fakePrisma({ id: "conv-1" })
    const service = new WebChatService(prisma as never, assistantWith(vi.fn()))
    const history = await service.history("user-1", 50)
    expect(prisma.chatMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "user-1", conversationId: "conv-1" }, take: 51 }),
    )
    expect(history.messages.map((m) => m.content)).toEqual(["first", "second"])
    expect(history.hasMore).toBe(false)
  })

  it("has no history before the first message", async () => {
    const service = new WebChatService(fakePrisma(null) as never, assistantWith(vi.fn()))
    expect(await service.history("user-1", 50)).toEqual({ conversation: null, messages: [], hasMore: false })
  })

  it("returns the earlier reply when the same client message is sent again", async () => {
    const prisma = fakePrisma({ id: "conv-1" })
    const earlier = { id: "u1", role: "USER", content: "Spent 450", createdAt: new Date("2026-12-06T09:00:00Z") }
    const reply = { id: "a1", role: "ASSISTANT", content: "Added ₹450", createdAt: new Date("2026-12-06T09:00:01Z") }
    prisma.chatMessage.create.mockRejectedValueOnce(Object.assign(new Error("dup"), { code: "P2002" }))
    prisma.chatMessage.findUnique.mockResolvedValue(earlier)
    prisma.chatMessage.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(reply)
    const process = vi.fn()
    const service = new WebChatService(prisma as never, assistantWith(process))

    const result = await service.send("user-1", "Spent 450", "client-1")

    expect(process).not.toHaveBeenCalled()
    expect(prisma.chatMessage.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { source_externalMessageId: { source: "WEB", externalMessageId: "user-1:client-1" } },
      }),
    )
    expect(result.userMessage).toEqual({ ...earlier, parts: [] })
    expect(result.assistantMessage).toEqual({ ...reply, parts: [] })
  })

  it("answers a saved message that never got a reply", async () => {
    const prisma = fakePrisma({ id: "conv-1" })
    const earlier = { id: "u1", role: "USER", content: "Spent 450", createdAt: new Date() }
    prisma.chatMessage.create.mockRejectedValueOnce(Object.assign(new Error("dup"), { code: "P2002" }))
    prisma.chatMessage.findUnique.mockResolvedValue(earlier)
    prisma.chatMessage.findFirst.mockResolvedValue(null)
    const process = vi.fn().mockResolvedValue("Added ₹450")
    const service = new WebChatService(prisma as never, assistantWith(process))

    const result = await service.send("user-1", "Spent 450", "client-1")

    expect(process).toHaveBeenCalledTimes(1)
    expect(process.mock.calls[0]?.[0].message.messageId).toBe("u1")
    expect(result.assistantMessage.content).toBe("Added ₹450")
  })

  it("doesn't mistake a later message's reply for the retried one", async () => {
    const prisma = fakePrisma({ id: "conv-1" })
    const earlier = { id: "u1", role: "USER", content: "Spent 450", createdAt: new Date("2026-12-06T09:00:00Z") }
    const later = new Date("2026-12-06T09:05:00Z")
    prisma.chatMessage.create.mockRejectedValueOnce(Object.assign(new Error("dup"), { code: "P2002" }))
    prisma.chatMessage.findUnique.mockResolvedValue(earlier)
    prisma.chatMessage.findFirst.mockResolvedValueOnce({ createdAt: later }).mockResolvedValueOnce(null)
    const process = vi.fn().mockResolvedValue("Added ₹450")
    const service = new WebChatService(prisma as never, assistantWith(process))

    await service.send("user-1", "Spent 450", "client-1")

    const replyQuery = prisma.chatMessage.findFirst.mock.calls[1]?.[0]
    expect(replyQuery.where.createdAt).toEqual({ gte: earlier.createdAt, lt: later })
    expect(process).toHaveBeenCalledTimes(1)
  })

  describe("long conversations", () => {
    type Row = { id: string; userId: string; conversationId: string; role: string; content: string; createdAt: Date; parts: null }

    /** Reads the where/orderBy/take the service sends, the way Postgres would. */
    function pagedPrisma(rows: Row[]) {
      const matches = (row: Row, where: Record<string, unknown>): boolean =>
        Object.entries(where).every(([key, value]) => {
          if (key === "OR") return (value as Record<string, unknown>[]).some((branch) => matches(row, branch))
          const field = row[key as keyof Row]
          if (value && typeof value === "object" && !(value instanceof Date)) {
            const { lt } = value as { lt: Date | string }
            return field instanceof Date ? field < (lt as Date) : String(field) < String(lt)
          }
          return value instanceof Date ? (field as Date).getTime() === value.getTime() : field === value
        })
      return {
        conversation: { findFirst: vi.fn().mockResolvedValue({ id: "conv-1" }) },
        chatMessage: {
          findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => rows.find((row) => matches(row, where)) ?? null),
          findMany: vi.fn(async ({ where, take }: { where: Record<string, unknown>; take: number }) =>
            rows
              .filter((row) => matches(row, where))
              .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1))
              .slice(0, take),
          ),
          deleteMany: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
            const before = rows.length
            rows.splice(0, rows.length, ...rows.filter((row) => !matches(row, where)))
            return { count: before - rows.length }
          }),
        },
      }
    }

    // 25 messages; every pair shares a timestamp, so ties must be broken by id.
    const rows: Row[] = Array.from({ length: 25 }, (_, i) => ({
      id: `m-${String(i).padStart(2, "0")}`,
      userId: "user-1",
      conversationId: "conv-1",
      role: i % 2 ? "ASSISTANT" : "USER",
      content: `message ${i}`,
      createdAt: new Date(Date.UTC(2026, 11, 1, 10, Math.floor(i / 2))),
      parts: null,
    }))

    it("pages back through the whole conversation without repeats or gaps", async () => {
      const service = new WebChatService(pagedPrisma([...rows]) as never, assistantWith(vi.fn()))
      const seen: string[] = []
      let page = await service.history("user-1", 10)
      seen.unshift(...page.messages.map((m) => m.id))
      while (page.hasMore) {
        page = await service.history("user-1", 10, page.messages[0]!.id)
        seen.unshift(...page.messages.map((m) => m.id))
      }
      expect(seen).toEqual(rows.map((row) => row.id))
    })

    it("returns nothing older than a message that isn't the user's", async () => {
      const service = new WebChatService(pagedPrisma([...rows]) as never, assistantWith(vi.fn()))
      expect(await service.history("user-2", 10, "m-10")).toMatchObject({ messages: [], hasMore: false })
    })

    it("clears only this user's web messages", async () => {
      const all = [...rows, { ...rows[0]!, id: "other", userId: "user-2" }]
      const prisma = pagedPrisma(all)
      const service = new WebChatService(prisma as never, assistantWith(vi.fn()))
      expect(await service.clear("user-1")).toEqual({ cleared: 25 })
      expect(prisma.chatMessage.deleteMany).toHaveBeenCalledWith({ where: { userId: "user-1", conversationId: "conv-1" } })
      expect(all.map((row) => row.id)).toEqual(["other"])
    })
  })
})
