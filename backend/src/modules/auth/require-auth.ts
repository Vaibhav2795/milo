import type { FastifyReply, FastifyRequest, preHandlerHookHandler } from "fastify"

import type { AuthenticatedUser } from "./auth.types.js"
import { SESSION_COOKIE_NAME } from "./session-cookie.js"
import { sessionService } from "../index.js"

declare module "fastify" {
  interface FastifyRequest {
    user?: AuthenticatedUser
  }
}

export const requireAuth: preHandlerHookHandler = async (request, reply) => {
  const token = request.cookies[SESSION_COOKIE_NAME]

  if (!token) {
    return unauthenticated(reply)
  }

  const user = await sessionService.resolveAuthenticatedUser(token)

  if (!user) {
    return unauthenticated(reply)
  }

  request.user = user
}

export function currentUser(request: FastifyRequest): AuthenticatedUser {
  if (!request.user) {
    throw Object.assign(new Error("Authentication required"), { statusCode: 401 })
  }

  return request.user
}

function unauthenticated(reply: FastifyReply) {
  return reply.status(401).send({ message: "Authentication required" })
}
