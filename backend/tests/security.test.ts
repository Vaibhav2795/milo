import { Writable } from "node:stream"
import { beforeEach, describe, expect, it, vi } from "vitest"
import pino from "pino"

import { loggerRedact } from "../src/app.js"

import { withSessionCookie } from "./with-session.js"
import Fastify from "fastify"

import { createTelegramWebhook } from "../src/modules/telegram/telegram.webhook.factory.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const WEBHOOK_SECRET = "test-webhook-secret"

const { transactionService, financialService } = vi.hoisted(() => ({
  transactionService: {
    createTransaction: vi.fn(),
    getTransactions: vi.fn(),
    getTransactionById: vi.fn(),
    updateTransaction: vi.fn(),
    deleteTransaction: vi.fn(),
  },
  financialService: {
    getMonthlySummary: vi.fn(),
    getCategorySummary: vi.fn(),
    getMerchantSummary: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  transactionService,
  financialService,
  userService: {},
  goalService: {},
  goalContributionService: {},
  categoryService: {},
  telegramUpdateRepository: {},
  sessionService: {
    resolveAuthenticatedUser: async (token: string) =>
      token === "test-session"
        ? { id: "ac76ac05-412e-423f-8c9e-362df136c86e", email: "user@example.com" }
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

describe("Security & error handling", () => {
  describe("HTTP app", () => {
    let app: Awaited<ReturnType<typeof buildTestApp>>

    async function buildTestApp() {
      const { buildApp } = await import("../src/app.js")
      const instance = buildApp()
      await instance.ready()
      return withSessionCookie(instance)
    }

    beforeEach(async () => {
      vi.clearAllMocks()
      app = await buildTestApp()
    })

    it("registers Helmet security headers", async () => {
      const response = await app.inject({
        method: "GET",
        url: "/health",
      })

      expect(response.headers["x-content-type-options"]).toBe("nosniff")
      expect(response.headers["x-frame-options"]).toBeDefined()
    })

    it("registers CORS headers", async () => {
      const response = await app.inject({
        method: "OPTIONS",
        url: "/health",
        headers: {
          origin: "http://localhost:3000",
          "access-control-request-method": "GET",
        },
      })

      expect(response.headers["access-control-allow-origin"]).toBe(
        "http://localhost:3000",
      )
    })

    it("exposes rate-limit headers", async () => {
      const response = await app.inject({
        method: "GET",
        url: "/health",
      })

      expect(response.headers["x-ratelimit-limit"]).toBeDefined()
      expect(response.headers["x-ratelimit-remaining"]).toBeDefined()
    })

    it("rejects invalid transaction IDs", async () => {
      const response = await app.inject({
        method: "GET",
        url: `/api/transactions/not-a-uuid?userId=${userId}`,
      })

      expect(response.statusCode).toBe(400)
      expect(response.json().error.code).toBe("VALIDATION_ERROR")
    })

    it("rejects malformed query parameters", async () => {
      const response = await app.inject({
        method: "GET",
        url: "/api/transactions?userId=not-a-uuid&page=abc",
      })

      expect(response.statusCode).toBe(400)
      expect(response.json().error.code).toBe("VALIDATION_ERROR")
    })

    it("rejects invalid financial query parameters", async () => {
      const response = await app.inject({
        method: "GET",
        url: `/api/financial/summary?userId=${userId}&month=13`,
      })

      expect(response.statusCode).toBe(400)
      expect(response.json().error.code).toBe("VALIDATION_ERROR")
    })

    it("returns a generic 500 for unexpected database errors", async () => {
      transactionService.getTransactions.mockRejectedValue(
        new Error("P1001: Can't reach database server at localhost:5432"),
      )

      const response = await app.inject({
        method: "GET",
        url: `/api/transactions?userId=${userId}`,
      })

      expect(response.statusCode).toBe(500)
      expect(response.json()).toEqual({
        error: {
          code: "INTERNAL_ERROR",
          message: "Internal server error",
        },
      })
      expect(JSON.stringify(response.json())).not.toContain("P1001")
      expect(JSON.stringify(response.json())).not.toContain("localhost:5432")
    })

    it("does not leak bot token via transaction create validation errors", async () => {
      const response = await app.inject({
        method: "POST",
        url: `/api/transactions?userId=${userId}`,
        payload: {
          type: "EXPENSE",
          amount: -10,
          source: "MANUAL",
        },
      })

      expect(response.statusCode).toBe(400)
      expect(JSON.stringify(response.json())).not.toContain(
        process.env.TELEGRAM_BOT_TOKEN,
      )
    })
  })

  describe("Telegram webhook security", () => {
    it("validates the webhook secret", async () => {
      const app = Fastify({ logger: false })

      app.post(
        "/api/webhooks/telegram",
        createTelegramWebhook({
          webhookSecret: WEBHOOK_SECRET,
          telegramUpdateRepository: {
            findByUpdateId: vi.fn(),
            createReceived: vi.fn(),
            markProcessed: vi.fn(),
            markFailed: vi.fn(),
          },
          telegramHandler: {
            handleMessage: vi.fn(),
          },
        }),
      )

      await app.ready()

      const unauthorized = await app.inject({
        method: "POST",
        url: "/api/webhooks/telegram",
        headers: {
          "x-telegram-bot-api-secret-token": "wrong",
        },
        payload: { update_id: 1 },
      })

      expect(unauthorized.statusCode).toBe(401)

      const authorized = await app.inject({
        method: "POST",
        url: "/api/webhooks/telegram",
        headers: {
          "x-telegram-bot-api-secret-token": WEBHOOK_SECRET,
        },
        payload: { not: "a telegram update" },
      })

      // Invalid body is acknowledged with 200 after secret check
      expect(authorized.statusCode).toBe(200)
    })

    it("redacts challenge tokens and the bot token from logs", () => {
      const lines: string[] = []
      const stream = new Writable({
        write(chunk, _encoding, callback) {
          lines.push(chunk.toString())
          callback()
        },
      })
      const log = pino({ redact: loggerRedact }, stream)
      const challenge = "raw-link-challenge-secret"
      const tokenHash = "stored-challenge-hash"
      const botToken = "123456:telegram-bot-token"

      log.info({ challenge, tokenHash, TELEGRAM_BOT_TOKEN: botToken }, "telegram link")

      const output = lines.join("")
      expect(output).not.toContain(challenge)
      expect(output).not.toContain(tokenHash)
      expect(output).not.toContain(botToken)
      expect(output).toContain("[Redacted]")
    })

    it("never includes the bot token in Telegram client errors", async () => {
      const token = process.env.TELEGRAM_BOT_TOKEN!
      const { TelegramClient } = await import(
        "../src/modules/telegram/telegram.client.js"
      )

      const originalFetch = globalThis.fetch
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({
          ok: false,
          description: "Forbidden: bot was blocked by the user",
        }),
      }) as typeof fetch

      try {
        const client = new TelegramClient()

        await expect(client.sendMessage(1, "hi")).rejects.toSatisfy(
          (error: unknown) => {
            const message =
              error instanceof Error ? error.message : String(error)

            return (
              message === "Forbidden: bot was blocked by the user" &&
              !message.includes(token) &&
              !message.includes("api.telegram.org/bot")
            )
          },
        )
      } finally {
        globalThis.fetch = originalFetch
      }
    })
  })
})
