import { beforeEach, describe, expect, it, vi } from "vitest"

import { withSessionCookie } from "./with-session.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b8e1c2d3-4f56-4789-a012-3456789abcde"

const { channelLinkService } = vi.hoisted(() => ({
  channelLinkService: {
    getLinkedChannels: vi.fn(),
    linkTelegram: vi.fn(),
    unlinkTelegram: vi.fn(),
    linkWhatsApp: vi.fn(),
    unlinkWhatsApp: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  channelLinkService,
  goalService: {},
  goalContributionService: {},
  transactionService: {},
  financialService: {},
  userService: {},
  categoryService: {},
  budgetService: {},
  preferencesService: {},
  recurringTransactionService: {},
  dashboardService: {},
  insightsService: {},
  telegramUpdateRepository: {},
  sessionService: {
    resolveAuthenticatedUser: async (token: string) =>
      token === "test-session"
        ? { id: userId, email: "user@example.com" }
        : null,
  },
  chatMessageRepository: {},
}))

vi.mock("../src/modules/telegram/telegram.webhook.js", () => ({
  telegramWebhook: vi.fn(async (_request: unknown, reply: { status: (code: number) => { send: (body: unknown) => unknown } }) =>
    reply.status(200).send({ ok: true }),
  ),
  createTelegramWebhook: vi.fn(),
}))

vi.mock("../src/db/prisma.js", () => ({
  prisma: {},
}))

const disconnected = {
  telegram: { connected: false },
  whatsapp: { connected: false },
}

describe("account channel routes", () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>

  async function buildTestApp() {
    const { buildApp } = await import("../src/app.js")
    const instance = buildApp()
    await instance.ready()
    return withSessionCookie(instance)
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    channelLinkService.getLinkedChannels.mockResolvedValue(disconnected)
    channelLinkService.linkTelegram.mockResolvedValue({ created: true })
    channelLinkService.linkWhatsApp.mockResolvedValue({ created: true })
    channelLinkService.unlinkTelegram.mockResolvedValue(undefined)
    channelLinkService.unlinkWhatsApp.mockResolvedValue(undefined)
    app = await buildTestApp()
  })

  it("requires a session for every channel endpoint", async () => {
    const anonymous = { cookies: { milo_session: "missing" } }
    const requests = [
      app.inject({ method: "GET", url: "/api/account/channels", ...anonymous }),
      app.inject({ method: "POST", url: "/api/account/channels/telegram", payload: { externalUserId: "123" }, ...anonymous }),
      app.inject({ method: "POST", url: "/api/account/channels/whatsapp", payload: { externalUserId: "555" }, ...anonymous }),
      app.inject({ method: "DELETE", url: "/api/account/channels/telegram", ...anonymous }),
      app.inject({ method: "DELETE", url: "/api/account/channels/whatsapp", ...anonymous }),
    ]

    const responses = await Promise.all(requests)
    for (const response of responses) {
      expect(response.statusCode).toBe(401)
      expect(response.json()).toEqual({ message: "Authentication required" })
    }
    expect(channelLinkService.getLinkedChannels).not.toHaveBeenCalled()
    expect(channelLinkService.linkTelegram).not.toHaveBeenCalled()
  })

  it("links Telegram for the session user and ignores a client userId", async () => {
    channelLinkService.getLinkedChannels.mockResolvedValue({
      telegram: { connected: true, username: "vaibhav" },
      whatsapp: { connected: false },
    })

    const response = await app.inject({
      method: "POST",
      url: "/api/account/channels/telegram",
      payload: {
        externalUserId: "123456789",
        username: "vaibhav",
        firstName: "Vaibhav",
        userId: otherUserId,
      },
    })

    expect(response.statusCode).toBe(201)
    expect(response.json().telegram).toEqual({ connected: true, username: "vaibhav" })
    expect(channelLinkService.linkTelegram).toHaveBeenCalledWith(userId, {
      externalUserId: "123456789",
      username: "vaibhav",
      firstName: "Vaibhav",
    })
    expect(JSON.stringify(channelLinkService.linkTelegram.mock.calls)).not.toContain(otherUserId)
  })

  it("returns 409 when Telegram is already linked", async () => {
    const { UserChannelAlreadyLinkedError, ChannelOwnedByAnotherUserError } = await import("../src/modules/identity/channel-link.errors.js")
    channelLinkService.linkTelegram.mockRejectedValueOnce(new UserChannelAlreadyLinkedError("Telegram"))
    const second = await app.inject({
      method: "POST",
      url: "/api/account/channels/telegram",
      payload: { externalUserId: "999" },
    })
    expect(second.statusCode).toBe(409)
    expect(second.json().error.message).toBe("This account already has a Telegram account linked.")

    channelLinkService.linkTelegram.mockRejectedValueOnce(new ChannelOwnedByAnotherUserError("Telegram"))
    const taken = await app.inject({
      method: "POST",
      url: "/api/account/channels/telegram",
      payload: { externalUserId: "123" },
    })
    expect(taken.statusCode).toBe(409)
    expect(taken.json().error.message).toBe("Telegram account is already linked to another Milo account.")
    expect(taken.json().error.message).not.toMatch(/prisma/i)
  })

  it("links and unlinks WhatsApp for the session user", async () => {
    channelLinkService.getLinkedChannels.mockResolvedValue({
      telegram: { connected: false },
      whatsapp: { connected: true },
    })

    const linked = await app.inject({
      method: "POST",
      url: "/api/account/channels/whatsapp",
      payload: { externalUserId: "919800000000", userId: otherUserId },
    })
    expect(linked.statusCode).toBe(201)
    expect(linked.json().whatsapp).toEqual({ connected: true })
    expect(channelLinkService.linkWhatsApp).toHaveBeenCalledWith(userId, { externalUserId: "919800000000" })

    const removed = await app.inject({
      method: "DELETE",
      url: `/api/account/channels/whatsapp?userId=${otherUserId}`,
    })
    expect(removed.statusCode).toBe(204)
    expect(channelLinkService.unlinkWhatsApp).toHaveBeenCalledWith(userId)
  })

  it("rejects an empty external user id", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/account/channels/telegram",
      payload: { externalUserId: "  " },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json().error.message).toBe("Invalid request")
    expect(channelLinkService.linkTelegram).not.toHaveBeenCalled()
  })

  it("unlinks Telegram for the session user", async () => {
    const response = await app.inject({ method: "DELETE", url: "/api/account/channels/telegram" })
    expect(response.statusCode).toBe(204)
    expect(channelLinkService.unlinkTelegram).toHaveBeenCalledWith(userId)
  })
})
