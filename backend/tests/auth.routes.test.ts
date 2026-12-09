import { beforeEach, describe, expect, it, vi } from "vitest"

import { EmailAlreadyRegisteredError, InvalidCredentialsError } from "../src/modules/auth/auth.errors.js"

const { authService, sessionService } = vi.hoisted(() => ({
  authService: {
    registerWithEmail: vi.fn(),
    loginWithEmail: vi.fn(),
    getEmailUser: vi.fn(),
  },
  sessionService: {
    createSession: vi.fn().mockResolvedValue({
      token: "raw-session-token",
      expiresAt: new Date("2026-10-25T00:00:00.000Z"),
    }),
    getSessionByToken: vi.fn(),
    resolveAuthenticatedUser: vi.fn(),
    revokeSession: vi.fn(),
    revokeAllUserSessions: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  authService,
  sessionService,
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

describe("auth routes", () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>

  async function buildTestApp() {
    const { buildApp } = await import("../src/app.js")
    const instance = buildApp()
    await instance.ready()
    return instance
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    app = await buildTestApp()
  })

  it("registers a user and returns only the safe identity", async () => {
    authService.registerWithEmail.mockResolvedValue({
      user: { id: "user-1", email: "vaibhav@example.com" },
    })

    const response = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        email: " Vaibhav@Example.COM ",
        password: "correct-horse",
      },
    })

    expect(response.statusCode).toBe(201)
    expect(response.json()).toEqual({
      user: { id: "user-1", email: "vaibhav@example.com" },
    })
    expect(authService.registerWithEmail).toHaveBeenCalledWith({
      email: "vaibhav@example.com",
      password: "correct-horse",
    })
    expect(response.body).not.toContain("passwordHash")
    expect(response.body).not.toContain("correct-horse")
    expect(response.body).not.toContain("raw-session-token")
    expect(response.body).not.toContain("tokenHash")
    expect(sessionCookie(response)).toContain("milo_session=raw-session-token")
    expect(sessionCookie(response)).toContain("HttpOnly")
    expect(sessionCookie(response)).toContain("SameSite=Lax")
    expect(sessionService.createSession).toHaveBeenCalledWith("user-1")
  })

  it("rejects an invalid email and a too-short password before registration", async () => {
    const invalidEmail = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { email: "not-an-email", password: "correct-horse" },
    })
    const shortPassword = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { email: "vaibhav@example.com", password: "tiny" },
    })

    expect(invalidEmail.statusCode).toBe(400)
    expect(shortPassword.statusCode).toBe(400)
    expect(authService.registerWithEmail).not.toHaveBeenCalled()
    expect(shortPassword.body).not.toContain("tiny")
  })

  it("returns 409 when the email identity already exists", async () => {
    authService.registerWithEmail.mockRejectedValue(new EmailAlreadyRegisteredError())

    const response = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { email: "vaibhav@example.com", password: "correct-horse" },
    })

    expect(response.statusCode).toBe(409)
    expect(response.json().error.message).toBe("An account with this email already exists.")
    expect(response.body).not.toContain("P2002")
    expect(response.body).not.toContain("GOOGLE")
    expect(sessionService.createSession).not.toHaveBeenCalled()
  })

  it("logs in and keeps the password out of the response", async () => {
    authService.loginWithEmail.mockResolvedValue({
      user: { id: "user-1", email: "vaibhav@example.com" },
    })

    const response = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: " Vaibhav@Example.COM ", password: "correct-horse" },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      user: { id: "user-1", email: "vaibhav@example.com" },
    })
    expect(authService.loginWithEmail).toHaveBeenCalledWith({
      email: "vaibhav@example.com",
      password: "correct-horse",
    })
    expect(response.body).not.toContain("passwordHash")
    expect(response.body).not.toContain("correct-horse")
    expect(response.body).not.toContain("raw-session-token")
    expect(sessionCookie(response)).toContain("milo_session=")
  })

  it("does not set a session cookie when login fails", async () => {
    authService.loginWithEmail.mockRejectedValue(new InvalidCredentialsError())

    const response = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "vaibhav@example.com", password: "correct-horse" },
    })

    expect(response.statusCode).toBe(401)
    expect(sessionService.createSession).not.toHaveBeenCalled()
    expect(response.headers["set-cookie"]).toBeUndefined()
  })

  it("returns the same generic 401 for invalid credentials", async () => {
    authService.loginWithEmail.mockRejectedValue(new InvalidCredentialsError())

    const response = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "vaibhav@example.com", password: "correct-horse" },
    })

    expect(response.statusCode).toBe(401)
    expect(response.json()).toEqual({
      error: {
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password.",
      },
    })
  })

  it("returns the signed-in user for a valid session cookie", async () => {
    sessionService.resolveAuthenticatedUser.mockResolvedValue({
      id: "user-1",
      email: "vaibhav@example.com",
    })

    const response = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      cookies: { milo_session: "raw-session-token" },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      user: { id: "user-1", email: "vaibhav@example.com" },
    })
    expect(sessionService.resolveAuthenticatedUser).toHaveBeenCalledWith("raw-session-token")
    expect(response.body).not.toContain("passwordHash")
    expect(response.body).not.toContain("tokenHash")
    expect(response.body).not.toContain("raw-session-token")
  })

  it("requires authentication when the session cookie is missing or invalid", async () => {
    const missing = await app.inject({ method: "GET", url: "/api/auth/me" })

    sessionService.resolveAuthenticatedUser.mockResolvedValue(null)
    const invalid = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      cookies: { milo_session: "expired-or-revoked" },
    })

    expect(missing.statusCode).toBe(401)
    expect(invalid.statusCode).toBe(401)
    expect(missing.json()).toEqual({ message: "Authentication required" })
    expect(invalid.json()).toEqual({ message: "Authentication required" })
  })

  it("revokes the session and clears the cookie on logout", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      cookies: { milo_session: "raw-session-token" },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ success: true })
    expect(sessionService.revokeSession).toHaveBeenCalledWith("raw-session-token")
    expect(sessionCookie(response)).toContain("milo_session=")
    expect(response.body).not.toContain("raw-session-token")
  })

  it("succeeds when logout has no session cookie", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ success: true })
    expect(sessionService.revokeSession).not.toHaveBeenCalled()
  })
})

function sessionCookie(response: { headers: Record<string, unknown> }) {
  const header = response.headers["set-cookie"]
  return Array.isArray(header) ? header.join(";") : String(header ?? "")
}
