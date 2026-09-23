import Fastify from "fastify"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  createTelegramWebhook,
  type TelegramWebhookDeps,
} from "../src/modules/telegram/telegram.webhook.factory.js"

const WEBHOOK_SECRET = "test-webhook-secret"

function validMessageUpdate(updateId = 1001) {
  return {
    update_id: updateId,
    message: {
      message_id: 42,
      date: 1_700_000_000,
      text: "/expense 450 Swiggy",
      from: {
        id: 123,
        is_bot: false,
        first_name: "Vaibhav",
      },
      chat: {
        id: 123,
        type: "private",
      },
    },
  }
}

describe("telegramWebhook", () => {
  let telegramUpdateRepository: {
    findByUpdateId: ReturnType<typeof vi.fn>
    createReceived: ReturnType<typeof vi.fn>
    markProcessed: ReturnType<typeof vi.fn>
    markFailed: ReturnType<typeof vi.fn>
  }
  let telegramHandler: {
    handleMessage: ReturnType<typeof vi.fn>
  }
  let app: ReturnType<typeof Fastify>

  beforeEach(async () => {
    telegramUpdateRepository = {
      findByUpdateId: vi.fn().mockResolvedValue(null),
      createReceived: vi.fn().mockResolvedValue({ id: "update-row-1" }),
      markProcessed: vi.fn().mockResolvedValue({}),
      markFailed: vi.fn().mockResolvedValue({}),
    }

    telegramHandler = {
      handleMessage: vi.fn().mockResolvedValue(undefined),
    }

    app = Fastify({ logger: false })

    app.post(
      "/api/webhooks/telegram",
      createTelegramWebhook({
        webhookSecret: WEBHOOK_SECRET,
        telegramUpdateRepository:
          telegramUpdateRepository as TelegramWebhookDeps["telegramUpdateRepository"],
        telegramHandler:
          telegramHandler as TelegramWebhookDeps["telegramHandler"],
      }),
    )

    await app.ready()
  })

  it("returns 200 for a valid secret", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/webhooks/telegram",
      headers: {
        "x-telegram-bot-api-secret-token": WEBHOOK_SECRET,
      },
      payload: validMessageUpdate(),
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ ok: true })
  })

  it("returns 401 for an invalid secret", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/webhooks/telegram",
      headers: {
        "x-telegram-bot-api-secret-token": "wrong-secret",
      },
      payload: validMessageUpdate(),
    })

    expect(response.statusCode).toBe(401)
    expect(telegramUpdateRepository.createReceived).not.toHaveBeenCalled()
  })

  it("returns 200 for an invalid payload", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/webhooks/telegram",
      headers: {
        "x-telegram-bot-api-secret-token": WEBHOOK_SECRET,
      },
      payload: { not: "a telegram update" },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ ok: true })
    expect(telegramUpdateRepository.createReceived).not.toHaveBeenCalled()
  })

  it("processes a new update", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/webhooks/telegram",
      headers: {
        "x-telegram-bot-api-secret-token": WEBHOOK_SECRET,
      },
      payload: validMessageUpdate(2002),
    })

    expect(response.statusCode).toBe(200)
    expect(telegramUpdateRepository.createReceived).toHaveBeenCalledWith(
      BigInt(2002),
    )
    expect(telegramHandler.handleMessage).toHaveBeenCalled()
    expect(telegramUpdateRepository.markProcessed).toHaveBeenCalledWith(
      "update-row-1",
    )
    expect(telegramUpdateRepository.markFailed).not.toHaveBeenCalled()
  })

  it("ignores a duplicate update", async () => {
    telegramUpdateRepository.findByUpdateId.mockResolvedValue({
      id: "existing",
      status: "PROCESSED",
    })

    const response = await app.inject({
      method: "POST",
      url: "/api/webhooks/telegram",
      headers: {
        "x-telegram-bot-api-secret-token": WEBHOOK_SECRET,
      },
      payload: validMessageUpdate(3003),
    })

    expect(response.statusCode).toBe(200)
    expect(telegramUpdateRepository.createReceived).not.toHaveBeenCalled()
    expect(telegramHandler.handleMessage).not.toHaveBeenCalled()
  })

  it("marks processing failure as FAILED", async () => {
    telegramHandler.handleMessage.mockRejectedValue(new Error("boom"))

    const response = await app.inject({
      method: "POST",
      url: "/api/webhooks/telegram",
      headers: {
        "x-telegram-bot-api-secret-token": WEBHOOK_SECRET,
      },
      payload: validMessageUpdate(4004),
    })

    expect(response.statusCode).toBe(200)
    expect(telegramUpdateRepository.markFailed).toHaveBeenCalledWith(
      "update-row-1",
    )
    expect(telegramUpdateRepository.markProcessed).not.toHaveBeenCalled()
  })
})
