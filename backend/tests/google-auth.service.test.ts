import { describe, expect, it, vi } from "vitest"

import { GoogleAccountExistsError, GoogleSignInError } from "../src/modules/auth/auth.errors.js"
import { AuthService } from "../src/modules/auth/auth.service.js"
import type { AuthRepository } from "../src/modules/auth/auth.repository.js"

function repository(overrides: Partial<AuthRepository> = {}): AuthRepository {
  return {
    findEmailIdentity: vi.fn(),
    findEmailIdentityByUserId: vi.fn(),
    findGoogleIdentity: vi.fn().mockResolvedValue(null),
    findIdentityByEmail: vi.fn().mockResolvedValue(null),
    createEmailUser: vi.fn(),
    createGoogleUser: vi.fn().mockResolvedValue({
      user: { id: "user-1" },
      identity: { userId: "user-1", email: "user@example.com", passwordHash: null },
    }),
    ...overrides,
  } as AuthRepository
}

const verified = {
  sub: "google-subject-123",
  email: " User@Example.com ",
  emailVerified: true,
}

describe("AuthService Google login", () => {
  it("logs in the existing user for a known Google subject", async () => {
    const authRepository = repository({
      findGoogleIdentity: vi.fn().mockResolvedValue({
        userId: "user-1",
        email: "user@example.com",
      }),
    })
    const service = new AuthService(authRepository, {
      hashPassword: vi.fn(),
      verifyPassword: vi.fn(),
    })

    const result = await service.loginWithGoogle(verified)

    expect(result).toEqual({ user: { id: "user-1", email: "user@example.com" } })
    expect(authRepository.createGoogleUser).not.toHaveBeenCalled()
  })

  it("creates a Google identity for a new verified user and does not store a password", async () => {
    const authRepository = repository()
    const service = new AuthService(authRepository, {
      hashPassword: vi.fn(),
      verifyPassword: vi.fn(),
    })

    const result = await service.loginWithGoogle(verified)

    expect(result).toEqual({ user: { id: "user-1", email: "user@example.com" } })
    expect(authRepository.createGoogleUser).toHaveBeenCalledWith({
      providerAccountId: "google-subject-123",
      email: "user@example.com",
      firstName: null,
      lastName: null,
    })
    expect(authRepository.findGoogleIdentity).toHaveBeenCalledWith("google-subject-123")
  })

  it("keeps the Google name: on a new account, and filled in for an old one", async () => {
    const fresh = repository()
    const service = new AuthService(fresh, { hashPassword: vi.fn(), verifyPassword: vi.fn() })
    await service.loginWithGoogle({ ...verified, givenName: "Asha", familyName: "Rao" })
    expect(fresh.createGoogleUser).toHaveBeenCalledWith(expect.objectContaining({ firstName: "Asha", lastName: "Rao" }))

    const fillName = vi.fn()
    const known = repository({
      findGoogleIdentity: vi.fn().mockResolvedValue({ userId: "user-1", email: "user@example.com" }),
      fillName,
    })
    await new AuthService(known, { hashPassword: vi.fn(), verifyPassword: vi.fn() }).loginWithGoogle({
      ...verified,
      givenName: "Asha",
      familyName: null,
    })
    expect(fillName).toHaveBeenCalledWith("user-1", "Asha", null)
  })

  it("stores a typed name tidied, and a blank one as none", async () => {
    const setName = vi.fn()
    const service = new AuthService(repository({ setName }), { hashPassword: vi.fn(), verifyPassword: vi.fn() })
    await expect(service.setName("user-1", "  Asha   Rao ")).resolves.toBe("Asha Rao")
    expect(setName).toHaveBeenLastCalledWith("user-1", "Asha Rao")
    await expect(service.setName("user-1", "   ")).resolves.toBeNull()
    expect(setName).toHaveBeenLastCalledWith("user-1", null)
  })

  it("rejects an unverified Google email without creating a user", async () => {
    const authRepository = repository()
    const service = new AuthService(authRepository, {
      hashPassword: vi.fn(),
      verifyPassword: vi.fn(),
    })

    await expect(
      service.loginWithGoogle({ ...verified, emailVerified: false }),
    ).rejects.toBeInstanceOf(GoogleSignInError)
    expect(authRepository.createGoogleUser).not.toHaveBeenCalled()
  })

  it("does not link Google onto an existing email account", async () => {
    const authRepository = repository({
      findIdentityByEmail: vi.fn().mockResolvedValue({
        provider: "EMAIL",
        userId: "email-user",
      }),
    })
    const service = new AuthService(authRepository, {
      hashPassword: vi.fn(),
      verifyPassword: vi.fn(),
    })

    await expect(service.loginWithGoogle(verified)).rejects.toBeInstanceOf(GoogleAccountExistsError)
    expect(authRepository.createGoogleUser).not.toHaveBeenCalled()
  })
})
