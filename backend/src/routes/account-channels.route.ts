import type { FastifyPluginAsync, FastifyReply } from "fastify"

import { currentUser, requireAuth } from "../modules/auth/require-auth.js"
import {
  ChannelOwnedByAnotherUserError,
  UserChannelAlreadyLinkedError,
} from "../modules/identity/channel-link.errors.js"
import { linkTelegramSchema, linkWhatsAppSchema } from "../modules/identity/channel-link.schemas.js"
import { channelLinkService, telegramLinkService } from "../modules/index.js"

export const accountChannelsRoute: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAuth)

  app.get("/api/account/channels", async (request, reply) => {
    const channels = await channelLinkService.getLinkedChannels(currentUser(request).id)
    return reply.send(channels)
  })

  app.post("/api/account/channels/telegram/challenge", async (request, reply) => {
    try {
      const created = await telegramLinkService.createChallenge(currentUser(request).id)
      return reply.status(201).send({
        challenge: created.challenge,
        expiresAt: created.expiresAt.toISOString(),
      })
    } catch (error) {
      return sendChannelError(error, reply)
    }
  })

  // Temporary internal contract. The web flow must use the one-time challenge above.
  app.post("/api/account/channels/telegram", async (request, reply) => {
    const parsed = linkTelegramSchema.safeParse(request.body)

    if (!parsed.success) {
      return validationError(reply)
    }

    try {
      const result = await channelLinkService.linkTelegram(currentUser(request).id, parsed.data)
      const channels = await channelLinkService.getLinkedChannels(currentUser(request).id)
      return reply.status(result.created ? 201 : 200).send(channels)
    } catch (error) {
      return sendChannelError(error, reply)
    }
  })

  app.delete("/api/account/channels/telegram", async (request, reply) => {
    await channelLinkService.unlinkTelegram(currentUser(request).id)
    return reply.status(204).send()
  })

  app.post("/api/account/channels/whatsapp", async (request, reply) => {
    const parsed = linkWhatsAppSchema.safeParse(request.body)

    if (!parsed.success) {
      return validationError(reply)
    }

    try {
      const result = await channelLinkService.linkWhatsApp(currentUser(request).id, parsed.data)
      const channels = await channelLinkService.getLinkedChannels(currentUser(request).id)
      return reply.status(result.created ? 201 : 200).send(channels)
    } catch (error) {
      return sendChannelError(error, reply)
    }
  })

  app.delete("/api/account/channels/whatsapp", async (request, reply) => {
    await channelLinkService.unlinkWhatsApp(currentUser(request).id)
    return reply.status(204).send()
  })
}

function validationError(reply: FastifyReply) {
  return reply.status(400).send({
    error: {
      code: "VALIDATION_ERROR",
      message: "Invalid request",
    },
  })
}

function sendChannelError(error: unknown, reply: FastifyReply) {
  if (error instanceof ChannelOwnedByAnotherUserError || error instanceof UserChannelAlreadyLinkedError) {
    return reply.status(409).send({
      error: {
        code: "CONFLICT",
        message: error.message,
      },
    })
  }

  throw error
}
