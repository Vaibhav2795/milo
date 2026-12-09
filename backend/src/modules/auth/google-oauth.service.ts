import { OAuth2Client } from "google-auth-library"

import { GoogleSignInError } from "./auth.errors.js"

const AUTHORIZATION_URL = "https://accounts.google.com/o/oauth2/v2/auth"
const TOKEN_URL = "https://oauth2.googleapis.com/token"
const SCOPE = "openid email profile"

export interface GoogleOAuthConfig {
  clientId: string
  clientSecret: string
  redirectUri: string
}

export interface VerifiedGoogleIdentity {
  sub: string
  email: string
  emailVerified: boolean
  givenName?: string | null
  familyName?: string | null
}

export interface GoogleIdTokenVerifier {
  verify(idToken: string): Promise<VerifiedGoogleIdentity | null>
}

export function buildGoogleAuthorizationUrl(config: GoogleOAuthConfig, state: string): string {
  const url = new URL(AUTHORIZATION_URL)
  url.searchParams.set("client_id", config.clientId)
  url.searchParams.set("redirect_uri", config.redirectUri)
  url.searchParams.set("response_type", "code")
  url.searchParams.set("scope", SCOPE)
  url.searchParams.set("state", state)
  return url.toString()
}

export function createGoogleIdTokenVerifier(clientId: string): GoogleIdTokenVerifier {
  const client = new OAuth2Client(clientId)

  return {
    async verify(idToken: string) {
      const ticket = await client.verifyIdToken({
        idToken,
        audience: clientId,
      })
      const payload = ticket.getPayload()

      if (!payload?.sub || !payload.email) {
        return null
      }

      return {
        sub: payload.sub,
        email: payload.email,
        emailVerified: payload.email_verified === true,
        givenName: payload.given_name ?? null,
        familyName: payload.family_name ?? null,
      }
    },
  }
}

export class GoogleOAuthService {
  constructor(
    private readonly config: GoogleOAuthConfig,
    private readonly verifyIdToken: GoogleIdTokenVerifier,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  authorizationUrl(state: string): string {
    return buildGoogleAuthorizationUrl(this.config, state)
  }

  async exchangeCode(code: string): Promise<VerifiedGoogleIdentity> {
    const body = new URLSearchParams({
      code,
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      redirect_uri: this.config.redirectUri,
      grant_type: "authorization_code",
    })

    let response: Response

    try {
      response = await this.fetchImpl(TOKEN_URL, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body,
      })
    } catch {
      throw new GoogleSignInError()
    }

    if (!response.ok) {
      throw new GoogleSignInError()
    }

    const payload = (await response.json()) as { id_token?: unknown }
    if (typeof payload.id_token !== "string" || payload.id_token.length === 0) {
      throw new GoogleSignInError()
    }

    let identity: VerifiedGoogleIdentity | null

    try {
      identity = await this.verifyIdToken.verify(payload.id_token)
    } catch {
      throw new GoogleSignInError()
    }

    if (!identity) {
      throw new GoogleSignInError()
    }

    return identity
  }
}
