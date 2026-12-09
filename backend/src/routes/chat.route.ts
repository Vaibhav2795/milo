import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify"
import { z } from "zod"

import {
  ChooseOneError,
  DraftConflictError,
  DraftNotFoundError,
  InvalidDraftError,
  type ChatDrafts,
  type DraftView,
} from "../modules/assistant/drafts.js"
import { currentUser, requireAuth } from "../modules/auth/require-auth.js"
import { MAX_PHOTO_BYTES, PHOTO_TYPES } from "../modules/vision/photo-reader.js"
import type { WebChatService } from "../modules/chat/web-chat.service.js"
import type { Assistant } from "../modules/assistant/assistant.js"

const MAX_MESSAGE_LENGTH = 2000

const sendMessageSchema = z.object({
  content: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
  clientMessageId: z.string().uuid().optional(),
})

const photoSchema = z
  .object({
    /** The photo, base64 (no data: prefix). The app sends it shrunk to ~1600px. */
    image: z.string().min(100).max(Math.ceil((MAX_PHOTO_BYTES * 4) / 3) + 16),
    mimeType: z.enum(PHOTO_TYPES),
    /** A small preview kept on the message so the chat can show what was sent. */
    thumb: z
      .string()
      .max(60_000)
      .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/),
    caption: z.string().trim().max(500).default(""),
    clientMessageId: z.string().uuid().optional(),
  })
  .strict()

/** The first bytes of each format, so junk never reaches the model. */
function looksLikeImage(data: Buffer): boolean {
  const head = data.subarray(0, 12)
  return (
    (head[0] === 0xff && head[1] === 0xd8) || // JPEG
    head.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) || // PNG
    (head.subarray(0, 4).toString("ascii") === "RIFF" && head.subarray(8, 12).toString("ascii") === "WEBP") ||
    head.subarray(4, 8).toString("ascii") === "ftyp" // HEIC / HEIF
  )
}

const draftParamsSchema = z.object({ id: z.string().uuid() })

const confirmSchema = z
  .object({
    changes: z
      .object({
        type: z.enum(["EXPENSE", "INCOME", "TRANSFER"]).optional(),
        amount: z
          .string()
          .regex(/^\d{1,12}(?:\.\d{1,2})?$/)
          .refine((value) => Number(value) > 0)
          .optional(),
        merchant: z.string().trim().max(120).nullable().optional(),
        categoryId: z.string().uuid().nullable().optional(),
        date: z.string().datetime({ offset: true }).optional(),
        note: z.string().trim().max(500).nullable().optional(),
        name: z.string().trim().min(1).max(120).optional(),
        targetDate: z
          .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.string().datetime({ offset: true })])
          .nullable()
          .optional(),
        frequency: z.enum(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"]).optional(),
        /** A repeating payment's last date; "" or null clears it. */
        endDate: z
          .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.string().datetime({ offset: true }), z.literal("")])
          .nullable()
          .optional(),
      })
      .strict()
      .optional(),
    /** Which candidate to apply to: an id, or a merchant rule's key. */
    choiceId: z.string().trim().min(1).max(200).optional(),
    transactionId: z.string().uuid().optional(),
  })
  .strict()

const historyQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  /** A message id: return the page just before it. */
  before: z.string().uuid().optional(),
})

type Services = {
  chat: WebChatService
  drafts: ChatDrafts
  /** The rest of a transactions list shown in the chat. */
  lists?: Pick<Assistant, "moreTransactions">
}

type Options = {
  /** Injected in tests; built on first use otherwise, so importing the route stays side-effect free. */
  services?: Services
}

let defaultServices: Promise<Services> | null = null

async function loadDefaultServices(): Promise<Services> {
  defaultServices ??= (async () => {
    const [{ prisma }, { Assistant }, { createAssistantDeps }, { WebChatService }] = await Promise.all([
      import("../db/prisma.js"),
      import("../modules/assistant/assistant.js"),
      import("../modules/assistant/deps.js"),
      import("../modules/chat/web-chat.service.js"),
    ])
    const assistant = new Assistant(await createAssistantDeps())
    return { chat: new WebChatService(prisma, assistant), drafts: assistant.drafts, lists: assistant }
  })()
  return defaultServices
}

export const chatRoute: FastifyPluginAsync<Options> = async (app, options) => {
  const services = () => (options.services ? Promise.resolve(options.services) : loadDefaultServices())
  const service = async () => (await services()).chat

  app.addHook("preHandler", requireAuth)

  app.get("/api/chat/messages", async (request, reply) => {
    const query = historyQuerySchema.safeParse(request.query)

    if (!query.success) {
      return reply.status(400).send({
        error: { code: "VALIDATION_ERROR", message: "Invalid query" },
      })
    }

    const history = await (await service()).history(currentUser(request).id, query.data.limit, query.data.before)

    return reply.send(history)
  })

  app.delete(
    "/api/chat/messages",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => reply.send(await (await service()).clear(currentUser(request).id)),
  )

  app.post(
    "/api/chat/messages",
    {
      // Each message can call the AI provider: keep it well under the global limit.
      config: { rateLimit: { max: 30, timeWindow: "1 minute" } },
    },
    async (request, reply) => {
      const body = sendMessageSchema.safeParse(request.body)

      if (!body.success) {
        return reply.status(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message: `Messages must be 1–${MAX_MESSAGE_LENGTH} characters.`,
          },
        })
      }

      try {
        const result = await (await service()).send(
          currentUser(request).id,
          body.data.content,
          body.data.clientMessageId,
        )
        return reply.send(result)
      } catch (error) {
        request.log.error({ err: error }, "Web chat message failed")
        return reply.status(500).send({
          error: {
            code: "CHAT_FAILED",
            message: "Milo couldn’t answer that. Try again in a moment.",
          },
        })
      }
    },
  )

  app.post(
    "/api/chat/photo",
    {
      // A photo is one model call and a few MB: fewer than messages.
      config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
      bodyLimit: 10 * 1024 * 1024,
    },
    async (request, reply) => {
      const body = photoSchema.safeParse(request.body)
      if (!body.success) {
        return reply.status(400).send({ error: { code: "VALIDATION_ERROR", message: "Send a JPEG, PNG, WebP or HEIC photo under 6 MB." } })
      }
      const data = Buffer.from(body.data.image, "base64")
      if (data.length > MAX_PHOTO_BYTES) {
        return reply.status(413).send({ error: { code: "TOO_LARGE", message: "That photo is too large. Try one under 6 MB." } })
      }
      if (!looksLikeImage(data)) {
        return reply.status(415).send({ error: { code: "UNSUPPORTED_IMAGE", message: "That doesn't look like a photo Milo can read." } })
      }
      try {
        const result = await (await service()).sendPhoto(
          currentUser(request).id,
          { photo: { data, mimeType: body.data.mimeType }, thumb: body.data.thumb, caption: body.data.caption },
          body.data.clientMessageId,
        )
        return reply.send(result)
      } catch (error) {
        request.log.error({ err: error }, "Photo message failed")
        return reply.status(500).send({ error: { code: "CHAT_FAILED", message: "Milo couldn’t read that photo. Try again in a moment." } })
      }
    },
  )

  // A draft card's buttons. Each is safe to repeat: a second call returns the current state.
  const draftAction = (action: (drafts: ChatDrafts, userId: string, id: string, body: unknown) => Promise<DraftView>) =>
    async (request: FastifyRequest, reply: FastifyReply) => {
      const params = draftParamsSchema.safeParse(request.params)
      if (!params.success) {
        return reply.status(404).send({ error: { code: "NOT_FOUND", message: "Draft not found" } })
      }
      try {
        const draft = await action((await services()).drafts, currentUser(request).id, params.data.id, request.body)
        return reply.send({ draft })
      } catch (error) {
        return draftError(error, reply)
      }
    }

  // "Show more" on a transactions list: the list's own filters come back with how many are shown.
  // Every query is the signed-in user's own, whatever the filters say.
  app.post("/api/chat/transactions/more", async (request, reply) => {
    const body = moreSchema.safeParse(request.body ?? {})
    if (!body.success) {
      return reply.status(400).send({ error: { code: "VALIDATION_ERROR", message: "Invalid list" } })
    }
    const lists = (await services()).lists
    if (!lists) return reply.status(404).send({ error: { code: "NOT_FOUND", message: "Not available" } })
    return reply.send(await lists.moreTransactions(currentUser(request).id, body.data.query, body.data.offset))
  })

  app.post(
    "/api/chat/drafts/:id/confirm",
    draftAction(async (drafts, userId, id, rawBody) => {
      const body = confirmSchema.safeParse(rawBody ?? {})
      if (!body.success) throw new InvalidDraftError("Check the amount, name, date and category.")
      return drafts.confirm(userId, id, body.data)
    }),
  )

  app.post(
    "/api/chat/drafts/:id/discard",
    draftAction((drafts, userId, id) => drafts.discard(userId, id)),
  )

  app.post(
    "/api/chat/drafts/:id/undo",
    draftAction((drafts, userId, id) => drafts.undo(userId, id)),
  )

  // One card as it is now: the app asks after its transaction was edited in the details sheet.
  app.get(
    "/api/chat/drafts/:id",
    draftAction((drafts, userId, id) => drafts.view(userId, id)),
  )

  // A saved transaction's category, changed from its card. Undo sends the old one back.
  app.post(
    "/api/chat/drafts/:id/category",
    draftAction(async (drafts, userId, id, rawBody) => {
      const body = categorySchema.safeParse(rawBody ?? {})
      if (!body.success) throw new InvalidDraftError("Choose a category.")
      return drafts.changeCategory(userId, id, body.data.categoryId)
    }),
  )

  // "Always put this merchant in that category": answers with the rule's own card, which has Undo.
  app.post(
    "/api/chat/drafts/:id/remember-category",
    draftAction((drafts, userId, id) => drafts.rememberCategory(userId, id)),
  )
}

const categorySchema = z.object({ categoryId: z.string().uuid() }).strict()

const amountText = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/)
const moreSchema = z
  .object({
    query: z
      .object({
        merchant: z.string().trim().min(1).max(100).optional(),
        categoryId: z.string().uuid().optional(),
        type: z.enum(["EXPENSE", "INCOME", "TRANSFER"]).optional(),
        dateFrom: z.string().datetime().optional(),
        dateTo: z.string().datetime().optional(),
        minAmount: amountText.optional(),
        maxAmount: amountText.optional(),
        sortBy: z.enum(["DATE_DESC", "DATE_ASC", "AMOUNT_DESC", "AMOUNT_ASC"]),
      })
      .strict(),
    offset: z.number().int().min(0).max(100_000),
  })
  .strict()

function draftError(error: unknown, reply: FastifyReply) {
  if (error instanceof DraftNotFoundError) {
    return reply.status(404).send({ error: { code: "NOT_FOUND", message: "Draft not found" } })
  }
  if (error instanceof DraftConflictError) {
    return reply.status(409).send({
      error: { code: "DRAFT_CONFLICT", message: `This was already ${error.status.toLowerCase()}.` },
    })
  }
  if (error instanceof ChooseOneError) {
    return reply.status(400).send({ error: { code: "CHOOSE_ONE", message: error.message } })
  }
  if (error instanceof InvalidDraftError) {
    return reply.status(400).send({ error: { code: "VALIDATION_ERROR", message: error.message } })
  }
  throw error
}
