import type { FastifyPluginAsync } from "fastify"

import { currentUser, requireAuth } from "../modules/auth/require-auth.js"
import { dashboardService } from "../modules/index.js"

export const dashboardRoute: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAuth)

  app.get("/api/dashboard/overview", async (request, reply) => {
    const overview = await dashboardService.getOverview(currentUser(request).id)

    return reply.send(overview)
  })
}
