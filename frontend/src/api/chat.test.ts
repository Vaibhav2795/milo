import { afterEach, describe, expect, it, vi } from "vitest"
import { getWebChatHistory, sendWebChatMessage } from "./chat"

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

describe("web chat API", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("posts the message with the session cookie and no userId", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
      conversation: { id: "conv-1", channel: "WEB" },
      userMessage: { id: "m1", role: "USER", content: "Show my goals", createdAt: "2026-09-27T00:00:00.000Z" },
      assistantMessage: { id: "m2", role: "ASSISTANT", content: "You have no goals yet.", createdAt: "2026-09-27T00:00:01.000Z" },
    }))
    vi.stubGlobal("fetch", fetchMock)

    await sendWebChatMessage("Show my goals")

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe("/api/chat/messages")
    expect(init.method).toBe("POST")
    expect(init.credentials).toBe("include")
    expect(JSON.parse(String(init.body))).toEqual({ content: "Show my goals" })
    expect(url).not.toContain("userId")
    expect(String(init.body)).not.toContain("userId")
    expect(JSON.stringify(init.headers)).not.toContain("userId")
  })

  it("loads history with the session cookie and no userId", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ conversation: null, messages: [] }))
    vi.stubGlobal("fetch", fetchMock)

    const history = await getWebChatHistory()

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe("/api/chat/messages?limit=30")
    expect(init.credentials).toBe("include")
    expect(url).not.toContain("userId")
    expect(history).toEqual({ conversation: null, messages: [] })
  })

  it("sends the client message id when given", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}))
    vi.stubGlobal("fetch", fetchMock)
    await sendWebChatMessage("hi", "5b0c8a2e-6f1d-4c3a-9b7e-2d4f6a8c0e1f")
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(String(init.body))).toEqual({ content: "hi", clientMessageId: "5b0c8a2e-6f1d-4c3a-9b7e-2d4f6a8c0e1f" })
  })
})
