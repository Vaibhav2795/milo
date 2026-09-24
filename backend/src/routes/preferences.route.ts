import type { FastifyPluginAsync } from "fastify"

import { PreferencesUserNotFoundError } from "../modules/preferences/preferences.errors.js"
import {
  preferencesUserIdQuerySchema,
  updatePreferencesSchema,
} from "../modules/preferences/preferences.schema.js"
import { preferencesService } from "../modules/index.js"

export const preferencesRoute: FastifyPluginAsync = async (app) => {
  app.get("/api/users/preferences", async (request, reply) => {
    const query = preferencesUserIdQuerySchema.safeParse(request.query)

    if (!query.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: query.error.flatten(),
        },
      })
    }

    try {
      const preferences = await preferencesService.getOrCreate(query.data.userId)

      return reply.send({ data: preferences })
    } catch (error) {
      return sendPreferencesError(error, reply)
    }
  })

  app.patch("/api/users/preferences", async (request, reply) => {
    const query = preferencesUserIdQuerySchema.safeParse(request.query)

    if (!query.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: query.error.flatten(),
        },
      })
    }

    const parsed = updatePreferencesSchema.safeParse(request.body)

    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid preference data",
          details: parsed.error.flatten(),
        },
      })
    }

    try {
      const preferences = await preferencesService.update(query.data.userId, parsed.data)

      return reply.send({ data: preferences })
    } catch (error) {
      return sendPreferencesError(error, reply)
    }
  })
}

function sendPreferencesError(
  error: unknown,
  reply: { status: (code: number) => { send: (body: unknown) => unknown } },
) {
  if (error instanceof PreferencesUserNotFoundError) {
    return reply.status(404).send({
      error: {
        code: "NOT_FOUND",
        message: error.message,
      },
    })
  }

  throw error
}
