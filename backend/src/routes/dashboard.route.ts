import type { FastifyPluginAsync } from "fastify"

import { dashboardQuerySchema } from "../modules/dashboard/dashboard.schemas.js"
import { dashboardService } from "../modules/index.js"

export const dashboardRoute: FastifyPluginAsync = async (app) => {
  app.get("/api/dashboard/overview", async (request, reply) => {
    const parsed = dashboardQuerySchema.safeParse(request.query)

    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: parsed.error.flatten(),
        },
      })
    }

    const overview = await dashboardService.getOverview(parsed.data.userId)

    return reply.send(overview)
  })
}
