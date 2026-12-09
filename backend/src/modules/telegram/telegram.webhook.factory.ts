import type { FastifyReply, FastifyRequest } from "fastify"

import { telegramUpdateSchema } from "./telegram.types.js"
import type { TelegramCallbackQuery, TelegramMessage } from "./telegram.types.js"

export type TelegramWebhookDeps = {
  webhookSecret: string
  telegramUpdateRepository: {
    findByUpdateId: (
      updateId: bigint,
    ) => Promise<{ id: string; status: string } | null>
    createReceived: (updateId: bigint) => Promise<{ id: string }>
    markProcessed: (id: string) => Promise<unknown>
    markFailed: (id: string) => Promise<unknown>
  }
  telegramHandler: {
    handleMessage: (message: TelegramMessage) => Promise<void>
    handleCallback?: (query: TelegramCallbackQuery) => Promise<void>
  }
}

export function createTelegramWebhook(deps: TelegramWebhookDeps) {
  return async function telegramWebhook(
    request: FastifyRequest,
    reply: FastifyReply,
  ) {
    const secret = request.headers["x-telegram-bot-api-secret-token"]

    if (typeof secret !== "string" || secret !== deps.webhookSecret) {
      return reply.status(401).send({
        error: {
          code: "UNAUTHORIZED",
          message: "Unauthorized",
        },
      })
    }

    const parsed = telegramUpdateSchema.safeParse(request.body)

    if (!parsed.success) {
      request.log.warn(
        {
          errors: parsed.error.flatten(),
        },
        "Invalid Telegram update",
      )

      return reply.status(200).send({
        ok: true,
      })
    }

    const update = parsed.data
    const updateId = BigInt(update.update_id)

    const existingUpdate =
      await deps.telegramUpdateRepository.findByUpdateId(updateId)

    if (existingUpdate) {
      request.log.info(
        {
          updateId: update.update_id,
          status: existingUpdate.status,
        },
        "Duplicate Telegram update ignored",
      )

      return reply.status(200).send({
        ok: true,
      })
    }

    let telegramUpdate

    try {
      telegramUpdate =
        await deps.telegramUpdateRepository.createReceived(updateId)
    } catch (error) {
      if (isPrismaUniqueConstraintError(error)) {
        request.log.info(
          {
            updateId: update.update_id,
          },
          "Duplicate Telegram update detected during insert",
        )

        return reply.status(200).send({
          ok: true,
        })
      }

      throw error
    }

    try {
      if (update.message) {
        await deps.telegramHandler.handleMessage(update.message)
      } else if (update.callback_query) {
        await deps.telegramHandler.handleCallback?.(update.callback_query)
      }

      await deps.telegramUpdateRepository.markProcessed(telegramUpdate.id)

      return reply.status(200).send({
        ok: true,
      })
    } catch (error) {
      request.log.error(
        {
          err: error,
          updateId: update.update_id,
        },
        "Telegram update processing failed",
      )

      await deps.telegramUpdateRepository.markFailed(telegramUpdate.id)

      return reply.status(200).send({
        ok: true,
      })
    }
  }
}

function isPrismaUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  )
}
