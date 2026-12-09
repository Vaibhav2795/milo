import { afterEach, describe, expect, it, vi } from "vitest"
import { disconnectTelegram, disconnectWhatsApp, getConnectedChannels, createTelegramLinkChallenge } from "./channels"

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

describe("channel API", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("loads and disconnects channels without a client userId", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        telegram: { connected: true, username: "vaibhav" },
        whatsapp: { connected: false },
      }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(jsonResponse({ challenge: "abc123xyz", expiresAt: "2026-09-26T12:00:00.000Z" }, 201))
    vi.stubGlobal("fetch", fetchMock)

    await getConnectedChannels()
    await disconnectTelegram()
    await disconnectWhatsApp()
    await createTelegramLinkChallenge()

    const calls = fetchMock.mock.calls as [string, RequestInit][]
    expect(calls.map(([url]) => url)).toEqual([
      "/api/account/channels",
      "/api/account/channels/telegram",
      "/api/account/channels/whatsapp",
      "/api/account/channels/telegram/challenge",
    ])
    expect(calls[1]?.[1].method).toBe("DELETE")
    expect(calls[2]?.[1].method).toBe("DELETE")
    expect(calls[3]?.[1].method).toBe("POST")
    expect(calls[3]?.[1].body ?? undefined).toBeUndefined()
    const challengePosts = calls.filter(([url, init]) => init.method === "POST")
    expect(challengePosts.map(([url]) => url)).toEqual(["/api/account/channels/telegram/challenge"])
    for (const [url, init] of calls) {
      expect(url).not.toContain("userId")
      expect(init.credentials).toBe("include")
      const body = init.body ?? ""
      expect(body).not.toContain("userId")
      expect(body).not.toContain("telegramUserId")
      expect(body).not.toContain("externalUserId")
      expect(body).not.toContain("telegramUsername")
    }
  })
})
