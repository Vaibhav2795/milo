import { beforeEach, describe, expect, it, vi } from "vitest"

import { GoogleAccountExistsError, GoogleSignInError } from "../src/modules/auth/auth.errors.js"

const { authService, sessionService, googleOAuthService, oauthStateService } = vi.hoisted(() => ({
  authService: {
    registerWithEmail: vi.fn(),
    loginWithEmail: vi.fn(),
    loginWithGoogle: vi.fn(),
    getEmailUser: vi.fn(),
  },
  sessionService: {
    createSession: vi.fn().mockResolvedValue({
      token: "raw-session-token",
      expiresAt: new Date("2026-10-25T00:00:00.000Z"),
    }),
    resolveAuthenticatedUser: vi.fn(),
    revokeSession: vi.fn(),
  },
  googleOAuthService: {
    authorizationUrl: vi.fn(
      (state: string) =>
        `https://accounts.google.com/o/oauth2/v2/auth?client_id=google-client&redirect_uri=http%3A%2F%2Flocalhost%3A4000%2Fapi%2Fauth%2Fgoogle%2Fcallback&response_type=code&scope=openid+email+profile&state=${state}`,
    ),
    exchangeCode: vi.fn(),
  },
  oauthStateService: {
    createState: vi.fn(() => "oauth-state"),
    validateState: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  authService,
  sessionService,
  googleOAuthService,
  oauthStateService,
  goalService: {},
  goalContributionService: {},
  transactionService: {},
  financialService: {},
  userService: {},
  categoryService: {},
  budgetService: {},
  telegramUpdateRepository: {},
  chatMessageRepository: {},
}))

vi.mock("../src/modules/telegram/telegram.webhook.js", () => ({
  telegramWebhook: vi.fn(async (_request: unknown, reply: { status: (code: number) => { send: (body: unknown) => unknown } }) =>
    reply.status(200).send({ ok: true }),
  ),
  createTelegramWebhook: vi.fn(),
}))

vi.mock("../src/db/prisma.js", () => ({
  prisma: {},
}))

describe("Google auth routes", () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>

  async function buildTestApp() {
    const { buildApp } = await import("../src/app.js")
    const instance = buildApp()
    await instance.ready()
    return instance
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    sessionService.createSession.mockResolvedValue({
      token: "raw-session-token",
      expiresAt: new Date("2026-10-25T00:00:00.000Z"),
    })
    oauthStateService.createState.mockReturnValue("oauth-state")
    app = await buildTestApp()
  })

  it("tells the web app Google sign-in is offered when it's configured", async () => {
    const response = await app.inject({ method: "GET", url: "/api/auth/providers" })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ google: true })
  })

  it("lets the web app read API answers with its session cookie", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/auth/providers",
      headers: { origin: "http://localhost:3000" },
    })

    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:3000")
    expect(response.headers["access-control-allow-credentials"]).toBe("true")
  })

  it("redirects to Google without a Milo session", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/auth/google",
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toContain("https://accounts.google.com/o/oauth2/v2/auth")
    expect(response.headers.location).toContain("response_type=code")
    expect(response.headers.location).toContain("state=oauth-state")
    expect(String(response.headers.location)).not.toContain("test-google-secret")
    expect(sessionCookie(response)).toContain("milo_google_oauth_state=oauth-state")
    expect(sessionCookie(response)).toContain("HttpOnly")
    expect(sessionCookie(response)).toContain("SameSite=Lax")
    expect(sessionService.createSession).not.toHaveBeenCalled()
  })

  it("rejects a callback without a valid state or code and does not create a session", async () => {
    oauthStateService.validateState.mockReturnValue(false)

    const missing = await app.inject({
      method: "GET",
      url: "/api/auth/google/callback",
    })
    const invalid = await app.inject({
      method: "GET",
      url: "/api/auth/google/callback?code=auth-code&state=forged",
      cookies: { milo_google_oauth_state: "oauth-state" },
    })

    expect(missing.statusCode).toBe(401)
    expect(invalid.statusCode).toBe(401)
    expect(missing.json()).toEqual({ message: "Google sign-in could not be completed." })
    expect(googleOAuthService.exchangeCode).not.toHaveBeenCalled()
    expect(sessionService.createSession).not.toHaveBeenCalled()
  })

  it("sets the Milo session and redirects after a verified Google login", async () => {
    oauthStateService.validateState.mockReturnValue(true)
    googleOAuthService.exchangeCode.mockResolvedValue({
      sub: "google-subject-123",
      email: "user@example.com",
      emailVerified: true,
    })
    authService.loginWithGoogle.mockResolvedValue({
      user: { id: "user-1", email: "user@example.com" },
    })

    const response = await app.inject({
      method: "GET",
      url: "/api/auth/google/callback?code=auth-code&state=oauth-state",
      cookies: { milo_google_oauth_state: "oauth-state" },
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe("http://localhost:3000")
    expect(authService.loginWithGoogle).toHaveBeenCalledWith({
      sub: "google-subject-123",
      email: "user@example.com",
      emailVerified: true,
    })
    expect(sessionService.createSession).toHaveBeenCalledWith("user-1")
    expect(sessionCookie(response)).toContain("milo_session=raw-session-token")
    expect(response.body).not.toContain("raw-session-token")
    expect(response.body).not.toContain("auth-code")
    expect(response.body).not.toContain("passwordHash")
  })

  it("does not create a session when Google sign-in fails or the email already exists", async () => {
    oauthStateService.validateState.mockReturnValue(true)
    googleOAuthService.exchangeCode.mockRejectedValueOnce(new GoogleSignInError())

    const failed = await app.inject({
      method: "GET",
      url: "/api/auth/google/callback?code=auth-code&state=oauth-state",
      cookies: { milo_google_oauth_state: "oauth-state" },
    })

    googleOAuthService.exchangeCode.mockResolvedValueOnce({
      sub: "google-subject-123",
      email: "user@example.com",
      emailVerified: true,
    })
    authService.loginWithGoogle.mockRejectedValueOnce(new GoogleAccountExistsError())

    const collision = await app.inject({
      method: "GET",
      url: "/api/auth/google/callback?code=auth-code&state=oauth-state",
      cookies: { milo_google_oauth_state: "oauth-state" },
    })

    expect(failed.statusCode).toBe(401)
    expect(collision.statusCode).toBe(409)
    expect(collision.json().message).toBe(
      "An account with this email already exists. Sign in with your existing method.",
    )
    expect(sessionService.createSession).not.toHaveBeenCalled()
    expect(collision.body).not.toContain("GOOGLE")
    expect(collision.body).not.toContain("auth-code")
  })
})

function sessionCookie(response: { headers: Record<string, unknown> }) {
  const header = response.headers["set-cookie"]
  return Array.isArray(header) ? header.join(";") : String(header ?? "")
}
