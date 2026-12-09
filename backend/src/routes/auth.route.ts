import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify"

import { env } from "../../config/env.js"
import {
  AuthValidationError,
  EmailAlreadyRegisteredError,
  GoogleAccountExistsError,
  GoogleAuthUnavailableError,
  GoogleSignInError,
  InvalidCredentialsError,
} from "../modules/auth/auth.errors.js"
import { authCredentialsSchema } from "../modules/auth/auth.schemas.js"
import {
  GOOGLE_OAUTH_STATE_COOKIE,
  googleOAuthStateCookieOptions,
} from "../modules/auth/google-oauth-cookie.js"
import { SESSION_COOKIE_NAME, sessionCookieOptions } from "../modules/auth/session-cookie.js"
import { z } from "zod"
import { authService, googleOAuthService, oauthStateService, sessionService } from "../modules/index.js"

const cookieOptions = sessionCookieOptions({
  ttlDays: env.AUTH_SESSION_TTL_DAYS,
  secure: env.NODE_ENV === "production",
})

const oauthStateCookieOptions = googleOAuthStateCookieOptions(env.NODE_ENV === "production")

export const authRoute: FastifyPluginAsync = async (app) => {
  app.post("/api/auth/register", async (request, reply) => {
    const parsed = authCredentialsSchema.safeParse(request.body)

    if (!parsed.success) {
      return validationError(reply, parsed.error.flatten())
    }

    try {
      const result = await authService.registerWithEmail(parsed.data)
      await setSessionCookie(reply, result.user.id)
      return reply.status(201).send(result)
    } catch (error) {
      return sendAuthError(error, reply)
    }
  })

  app.post("/api/auth/login", async (request, reply) => {
    const parsed = authCredentialsSchema.safeParse(request.body)

    if (!parsed.success) {
      return validationError(reply, parsed.error.flatten())
    }

    try {
      const result = await authService.loginWithEmail(parsed.data)
      await setSessionCookie(reply, result.user.id)
      return reply.status(200).send(result)
    } catch (error) {
      return sendAuthError(error, reply)
    }
  })

  app.get("/api/auth/me", async (request, reply) => {
    const user = await resolveSessionUser(request)

    if (!user) {
      return reply.status(401).send({ message: "Authentication required" })
    }

    return reply.send(user)
  })

  app.patch("/api/auth/me", async (request, reply) => {
    const session = await resolveSessionUser(request)
    if (!session) {
      return reply.status(401).send({ message: "Authentication required" })
    }
    const parsed = nameSchema.safeParse(request.body)
    if (!parsed.success) {
      return validationError(reply, parsed.error.flatten())
    }
    const name = await authService.setName(session.user.id, parsed.data.name)
    return reply.send({ user: { ...session.user, name } })
  })

  // Which sign-in options this server offers, so the web app only shows what works.
  app.get("/api/auth/providers", async () => ({
    google: Boolean(googleOAuthService && env.GOOGLE_AUTH_SUCCESS_REDIRECT),
  }))

  app.get("/api/auth/google", async (_request, reply) => {
    if (!googleOAuthService || !env.GOOGLE_AUTH_SUCCESS_REDIRECT) {
      return sendAuthError(new GoogleAuthUnavailableError(), reply)
    }

    const state = oauthStateService.createState()
    reply.setCookie(GOOGLE_OAUTH_STATE_COOKIE, state, oauthStateCookieOptions)
    return reply.redirect(googleOAuthService.authorizationUrl(state))
  })

  app.get("/api/auth/google/callback", async (request, reply) => {
    const query = request.query as { code?: unknown; state?: unknown; error?: unknown }
    const code = typeof query.code === "string" ? query.code : undefined
    const state = typeof query.state === "string" ? query.state : undefined
    const cookieState = request.cookies[GOOGLE_OAUTH_STATE_COOKIE]

    reply.clearCookie(GOOGLE_OAUTH_STATE_COOKIE, oauthStateCookieOptions)

    if (!googleOAuthService || !env.GOOGLE_AUTH_SUCCESS_REDIRECT) {
      return sendAuthError(new GoogleAuthUnavailableError(), reply)
    }

    if (query.error || !code || !oauthStateService.validateState(cookieState, state)) {
      return sendAuthError(new GoogleSignInError(), reply)
    }

    try {
      const identity = await googleOAuthService.exchangeCode(code)
      const result = await authService.loginWithGoogle(identity)
      await setSessionCookie(reply, result.user.id)
      return reply.redirect(env.GOOGLE_AUTH_SUCCESS_REDIRECT)
    } catch (error) {
      return sendAuthError(error, reply)
    }
  })

  app.post("/api/auth/logout", async (request, reply) => {
    const token = readSessionCookie(request)

    if (token) {
      await sessionService.revokeSession(token)
    }

    reply.clearCookie(SESSION_COOKIE_NAME, cookieOptions)
    return reply.send({ success: true })
  })
}

async function setSessionCookie(reply: FastifyReply, userId: string) {
  const session = await sessionService.createSession(userId)
  reply.setCookie(SESSION_COOKIE_NAME, session.token, cookieOptions)
}

async function resolveSessionUser(request: FastifyRequest) {
  const token = readSessionCookie(request)

  if (!token) {
    return null
  }

  const user = await sessionService.resolveAuthenticatedUser(token)

  if (!user) {
    return null
  }

  return { user }
}

function readSessionCookie(request: FastifyRequest) {
  const token = request.cookies[SESSION_COOKIE_NAME]
  return token ? token : null
}

function validationError(reply: FastifyReply, details: unknown) {
  return reply.status(400).send({
    error: {
      code: "VALIDATION_ERROR",
      message: "Invalid request",
      details,
    },
  })
}

function sendAuthError(error: unknown, reply: FastifyReply) {
  if (error instanceof EmailAlreadyRegisteredError) {
    return reply.status(409).send({
      error: {
        code: "EMAIL_ALREADY_REGISTERED",
        message: error.message,
      },
    })
  }

  if (error instanceof InvalidCredentialsError) {
    return reply.status(401).send({
      error: {
        code: "INVALID_CREDENTIALS",
        message: error.message,
      },
    })
  }

  if (error instanceof GoogleAccountExistsError) {
    return reply.status(409).send({
      message: error.message,
    })
  }

  if (error instanceof GoogleSignInError) {
    return reply.status(401).send({
      message: error.message,
    })
  }

  if (error instanceof GoogleAuthUnavailableError) {
    return reply.status(503).send({
      message: error.message,
    })
  }

  if (error instanceof AuthValidationError) {
    return reply.status(400).send({
      error: {
        code: "VALIDATION_ERROR",
        message: error.message,
      },
    })
  }

  throw error
}

const nameSchema = z.object({ name: z.string().max(200) })
