import { describe, expect, it, vi } from "vitest"

import { GoogleSignInError } from "../src/modules/auth/auth.errors.js"
import {
  buildGoogleAuthorizationUrl,
  GoogleOAuthService,
} from "../src/modules/auth/google-oauth.service.js"

const config = {
  clientId: "google-client",
  clientSecret: "google-secret",
  redirectUri: "http://localhost:4000/api/auth/google/callback",
}

describe("Google OAuth", () => {
  it("builds an authorization URL with the server redirect and required parameters", () => {
    const url = new URL(buildGoogleAuthorizationUrl(config, "state-123"))

    expect(url.origin).toBe("https://accounts.google.com")
    expect(url.searchParams.get("client_id")).toBe("google-client")
    expect(url.searchParams.get("redirect_uri")).toBe(config.redirectUri)
    expect(url.searchParams.get("response_type")).toBe("code")
    expect(url.searchParams.get("scope")).toBe("openid email profile")
    expect(url.searchParams.get("state")).toBe("state-123")
    expect(url.toString()).not.toContain("google-secret")
  })

  it("exchanges the code and returns only the verified identity", async () => {
    let requestBody = ""
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      requestBody = String(init?.body ?? "")
      return Response.json({
        id_token: "signed-id-token",
        access_token: "google-access-token",
        refresh_token: "google-refresh-token",
      })
    })
    const verify = vi.fn(async () => ({
      sub: "google-subject-123",
      email: "user@example.com",
      emailVerified: true,
    }))
    const service = new GoogleOAuthService(config, { verify }, fetchImpl as typeof fetch)

    const identity = await service.exchangeCode("auth-code")

    expect(identity).toEqual({
      sub: "google-subject-123",
      email: "user@example.com",
      emailVerified: true,
    })
    expect(JSON.stringify(identity)).not.toContain("google-access-token")
    expect(JSON.stringify(identity)).not.toContain("google-refresh-token")
    expect(JSON.stringify(identity)).not.toContain("signed-id-token")
    expect(JSON.stringify(identity)).not.toContain("google-secret")
    expect(requestBody).toContain("code=auth-code")
    expect(requestBody).toContain(encodeURIComponent(config.redirectUri))
    expect(verify).toHaveBeenCalledWith("signed-id-token")
  })

  it("rejects a failed token exchange or an invalid identity", async () => {
    const failed = new GoogleOAuthService(
      config,
      { verify: vi.fn() },
      vi.fn(async () => new Response("no", { status: 400 })),
    )
    const invalid = new GoogleOAuthService(
      config,
      { verify: vi.fn(async () => null) },
      vi.fn(async () => Response.json({ id_token: "signed-id-token" })),
    )

    await expect(failed.exchangeCode("auth-code")).rejects.toBeInstanceOf(GoogleSignInError)
    await expect(invalid.exchangeCode("auth-code")).rejects.toBeInstanceOf(GoogleSignInError)
  })
})
