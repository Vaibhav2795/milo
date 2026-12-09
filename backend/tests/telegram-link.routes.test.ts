import { beforeEach, describe, expect, it, vi } from "vitest"

import { UserChannelAlreadyLinkedError } from "../src/modules/identity/channel-link.errors.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b8e1c2d3-4f56-4789-a012-3456789abcde"

const { telegramLinkService } = vi.hoisted(() => ({
  telegramLinkService: {
    createChallenge: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  telegramLinkService,
  channelLinkService: {
    getLinkedChannels: vi.fn(),
    linkTelegram: vi.fn(),
    unlinkTelegram: vi.fn(),
    linkWhatsApp: vi.fn(),
    unlinkWhatsApp: vi.fn(),
  },
  goalService: {},
  goalContributionService: {},
  transactionService: {},
  financialService: {},
  userService: {},
  categoryService: {},
  budgetService: {},
  sessionService: {
    resolveAuthenticatedUser: async (token: string) =>
      token === "test-session"
        ? { id: userId, email: "user@example.com" }
        : null,
  },
  telegramUpdateRepository: {},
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

describe("POST /api/account/channels/telegram/challenge", () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>

  async function buildTestApp() {
    const { buildApp } = await import("../src/app.js")
    const instance = buildApp()
    await instance.ready()
    return instance
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    app = await buildTestApp()
  })

  it("requires a session", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/account/channels/telegram/challenge",
    })

    expect(response.statusCode).toBe(401)
    expect(telegramLinkService.createChallenge).not.toHaveBeenCalled()
  })

  it("creates a challenge for the authenticated user and ignores a spoofed user id", async () => {
    telegramLinkService.createChallenge.mockResolvedValue({
      challenge: "raw-challenge",
      expiresAt: new Date("2026-09-26T12:10:00.000Z"),
    })

    const response = await app.inject({
      method: "POST",
      url: `/api/account/channels/telegram/challenge?userId=${otherUserId}`,
      cookies: { milo_session: "test-session" },
      payload: { userId: otherUserId, externalUserId: "999", telegramUsername: "spoof" },
    })

    expect(response.statusCode).toBe(201)
    expect(response.json()).toEqual({
      challenge: "raw-challenge",
      expiresAt: "2026-09-26T12:10:00.000Z",
    })
    expect(telegramLinkService.createChallenge).toHaveBeenCalledWith(userId)
    expect(response.body).not.toContain("tokenHash")
    expect(response.body).not.toContain(otherUserId)
  })

  it("returns a conflict when Telegram is already connected", async () => {
    telegramLinkService.createChallenge.mockRejectedValue(new UserChannelAlreadyLinkedError("Telegram"))

    const response = await app.inject({
      method: "POST",
      url: "/api/account/channels/telegram/challenge",
      cookies: { milo_session: "test-session" },
    })

    expect(response.statusCode).toBe(409)
    expect(response.json().error.code).toBe("CONFLICT")
  })
})
