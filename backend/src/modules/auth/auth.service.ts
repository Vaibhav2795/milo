import { authCredentialsSchema } from "./auth.schemas.js"
import {
  AuthValidationError,
  EmailAlreadyRegisteredError,
  GoogleAccountExistsError,
  GoogleSignInError,
  InvalidCredentialsError,
} from "./auth.errors.js"
import type { AuthRepository } from "./auth.repository.js"
import type { AuthResult } from "./auth.types.js"
import { normalizeEmail } from "./email.js"
import type { VerifiedGoogleIdentity } from "./google-oauth.service.js"
import type { PasswordHasher } from "./password.js"
import { passwordHasher } from "./password.js"

export class AuthService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly passwords: PasswordHasher = passwordHasher,
  ) {}

  async registerWithEmail(input: { email: string; password: string }): Promise<AuthResult> {
    const credentials = this.parseCredentials(input)
    const existing = await this.authRepository.findEmailIdentity(credentials.email)

    if (existing) {
      throw new EmailAlreadyRegisteredError()
    }

    const passwordHash = await this.passwords.hashPassword(credentials.password)
    const created = await this.authRepository.createEmailUser({
      email: credentials.email,
      passwordHash,
    })

    return {
      user: {
        id: created.user.id,
        email: credentials.email,
      },
    }
  }

  async getEmailUser(userId: string): Promise<AuthResult | null> {
    const identity = await this.authRepository.findEmailIdentityByUserId(userId)

    if (!identity?.email) {
      return null
    }

    return {
      user: {
        id: identity.userId,
        email: identity.email,
      },
    }
  }

  async loginWithEmail(input: { email: string; password: string }): Promise<AuthResult> {
    const credentials = this.parseCredentials(input)
    const identity = await this.authRepository.findEmailIdentity(credentials.email)

    if (!identity?.passwordHash) {
      throw new InvalidCredentialsError()
    }

    const matches = await this.passwords.verifyPassword(
      credentials.password,
      identity.passwordHash,
    )

    if (!matches) {
      throw new InvalidCredentialsError()
    }

    return {
      user: {
        id: identity.userId,
        email: identity.email ?? credentials.email,
      },
    }
  }

  async loginWithGoogle(identity: VerifiedGoogleIdentity): Promise<AuthResult> {
    if (!identity.emailVerified || !identity.sub || !identity.email) {
      throw new GoogleSignInError()
    }

    const email = normalizeEmail(identity.email)
    const existingGoogle = await this.authRepository.findGoogleIdentity(identity.sub)

    if (existingGoogle) {
      await this.authRepository.fillName?.(
        existingGoogle.userId,
        identity.givenName ?? null,
        identity.familyName ?? null,
      )
      return {
        user: {
          id: existingGoogle.userId,
          email: existingGoogle.email ?? email,
        },
      }
    }

    const existingEmail = await this.authRepository.findIdentityByEmail(email)

    if (existingEmail) {
      throw new GoogleAccountExistsError()
    }

    const created = await this.authRepository.createGoogleUser({
      providerAccountId: identity.sub,
      email,
      firstName: identity.givenName ?? null,
      lastName: identity.familyName ?? null,
    })

    return {
      user: {
        id: created.user.id,
        email,
      },
    }
  }

  /** Sets the display name; blank clears it. Returns what was stored. */
  async setName(userId: string, name: string): Promise<string | null> {
    const clean = name.replace(/\s+/g, " ").trim().slice(0, 60) || null
    await this.authRepository.setName(userId, clean)
    return clean
  }

  private parseCredentials(input: { email: string; password: string }) {
    const parsed = authCredentialsSchema.safeParse(input)

    if (!parsed.success) {
      throw new AuthValidationError()
    }

    return parsed.data
  }
}
