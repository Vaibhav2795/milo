import type { FastifyInstance } from "fastify"

export const authenticatedUser = {
  id: "ac76ac05-412e-423f-8c9e-362df136c86e",
  email: "user@example.com",
}

export const sessionService = {
  resolveAuthenticatedUser: async (token: string) => {
    if (token !== "test-session") {
      return null
    }

    return authenticatedUser
  },
  createSession: async () => ({ token: "test-session", expiresAt: new Date() }),
  getSessionByToken: async () => null,
  revokeSession: async () => undefined,
  revokeAllUserSessions: async () => undefined,
}

export function withSessionCookie(app: FastifyInstance) {
  const inject = app.inject.bind(app)

  app.inject = ((options) => {
    if (typeof options === "string") {
      return inject({
        url: options,
        cookies: { milo_session: "test-session" },
      })
    }

    return inject({
      ...options,
      cookies: {
        milo_session: "test-session",
        ...options.cookies,
      },
    })
  }) as FastifyInstance["inject"]

  return app
}
