import { describe, expect, it } from "vitest"

import { sessionCookieOptions } from "../src/modules/auth/session-cookie.js"

describe("session cookie options", () => {
  it("is httpOnly, lax, and secure only in production", () => {
    expect(sessionCookieOptions({ ttlDays: 30, secure: false })).toEqual({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: false,
      maxAge: 30 * 24 * 60 * 60,
    })

    expect(sessionCookieOptions({ ttlDays: 30, secure: true }).secure).toBe(true)
  })
})
