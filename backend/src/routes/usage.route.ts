import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify"
import { z } from "zod"

import { env } from "../../config/env.js"
import { currentUser, requireAuth } from "../modules/auth/require-auth.js"
import { allowanceService, planService, usageReportService } from "../modules/index.js"

export function isAdmin(email: string | null | undefined, admins: string[] = env.ADMIN_EMAILS): boolean {
  return !!email && admins.includes(email.trim().toLowerCase())
}

/** Admin routes answer 404 to everyone else, so they don't show they exist. */
async function requireAdmin(request: FastifyRequest, reply: FastifyReply) {
  if (!isAdmin(request.user?.email)) return reply.status(404).send({ error: { code: "NOT_FOUND", message: "Not found" } })
}

const reportQuery = z.object({ days: z.coerce.number().int().min(1).max(180).default(30) })
const usersQuery = z.object({ query: z.string().max(200).default("") })
const planBody = z.object({ plan: z.enum(["FREE", "PRO"]) }).strict()
const idParams = z.object({ id: z.string().uuid() })

/**
 * GET /api/usage: the user's own allowance today.
 * /api/admin/*: AI spend and plans, for the emails in ADMIN_EMAILS.
 */
export const usageRoute: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAuth)

  app.get("/api/usage", async (request) => {
    const user = currentUser(request)
    const status = await allowanceService.status(user.id)
    return { data: { ...status, isAdmin: isAdmin(user.email) } }
  })

  app.get("/api/admin/ai-usage", { preHandler: requireAdmin }, async (request, reply) => {
    const query = reportQuery.safeParse(request.query)
    if (!query.success) return reply.status(400).send({ error: { code: "VALIDATION_ERROR", message: "days must be 1–180." } })
    return { data: await usageReportService.report(query.data.days) }
  })

  app.get("/api/admin/users", { preHandler: requireAdmin }, async (request, reply) => {
    const query = usersQuery.safeParse(request.query)
    if (!query.success) return reply.status(400).send({ error: { code: "VALIDATION_ERROR", message: "Search is too long." } })
    return { data: await planService.find(query.data.query) }
  })

  app.patch("/api/admin/users/:id/plan", { preHandler: requireAdmin }, async (request, reply) => {
    const params = idParams.safeParse(request.params)
    const body = planBody.safeParse(request.body)
    if (!params.success || !body.success) {
      return reply.status(400).send({ error: { code: "VALIDATION_ERROR", message: "Send { plan: FREE | PRO }." } })
    }
    const plan = await planService.setPlan(params.data.id, body.data.plan)
    if (!plan) return reply.status(404).send({ error: { code: "NOT_FOUND", message: "No such user" } })
    return { data: { id: params.data.id, plan } }
  })
}
