import { beforeEach, describe, expect, it, vi } from "vitest"

import { EmailAlreadyRegisteredError, InvalidCredentialsError } from "../src/modules/auth/auth.errors.js"
import { AuthService } from "../src/modules/auth/auth.service.js"
import type { AuthRepository } from "../src/modules/auth/auth.repository.js"
import type { PasswordHasher } from "../src/modules/auth/password.js"

const hasher: PasswordHasher = {
  hashPassword: vi.fn(async (password: string) => `hashed:${password}`),
  verifyPassword: vi.fn(async (password: string, passwordHash: string) => {
    return passwordHash === `hashed:${password}`
  }),
}

function repository(overrides: Partial<AuthRepository> = {}): AuthRepository {
  return {
    findEmailIdentity: vi.fn().mockResolvedValue(null),
    createEmailUser: vi.fn().mockResolvedValue({
      user: { id: "user-1" },
      identity: { userId: "user-1", email: "vaibhav@example.com" },
    }),
    ...overrides,
  } as AuthRepository
}

describe("AuthService email authentication", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("creates a user and stores a hashed normalized email identity", async () => {
    const authRepository = repository()
    const service = new AuthService(authRepository, hasher)

    const result = await service.registerWithEmail({
      email: " Vaibhav@Example.COM ",
      password: "correct-horse",
    })

    expect(result).toEqual({
      user: { id: "user-1", email: "vaibhav@example.com" },
    })
    expect(authRepository.findEmailIdentity).toHaveBeenCalledWith("vaibhav@example.com")
    expect(authRepository.createEmailUser).toHaveBeenCalledWith({
      email: "vaibhav@example.com",
      passwordHash: "hashed:correct-horse",
    })
    expect(JSON.stringify(result)).not.toContain("correct-horse")
    expect(JSON.stringify(result)).not.toContain("passwordHash")
  })

  it("rejects a duplicate email without creating another user", async () => {
    const authRepository = repository({
      findEmailIdentity: vi.fn().mockResolvedValue({ id: "identity-1" }),
    })
    const service = new AuthService(authRepository, hasher)

    await expect(
      service.registerWithEmail({
        email: "vaibhav@example.com",
        password: "correct-horse",
      }),
    ).rejects.toBeInstanceOf(EmailAlreadyRegisteredError)
    expect(authRepository.createEmailUser).not.toHaveBeenCalled()
  })

  it("rejects an invalid email and a too-short password", async () => {
    const authRepository = repository()
    const service = new AuthService(authRepository, hasher)

    await expect(
      service.registerWithEmail({ email: "not-an-email", password: "correct-horse" }),
    ).rejects.toMatchObject({ statusCode: 400 })
    await expect(
      service.registerWithEmail({ email: "vaibhav@example.com", password: "short" }),
    ).rejects.toMatchObject({ statusCode: 400 })
    expect(authRepository.createEmailUser).not.toHaveBeenCalled()
  })

  it("logs in with a normalized email and the original password", async () => {
    const authRepository = repository({
      findEmailIdentity: vi.fn().mockResolvedValue({
        userId: "user-1",
        email: "vaibhav@example.com",
        passwordHash: "hashed:correct-horse",
      }),
    })
    const service = new AuthService(authRepository, hasher)

    const result = await service.loginWithEmail({
      email: " Vaibhav@Example.COM ",
      password: "correct-horse",
    })

    expect(authRepository.findEmailIdentity).toHaveBeenCalledWith("vaibhav@example.com")
    expect(hasher.verifyPassword).toHaveBeenCalledWith("correct-horse", "hashed:correct-horse")
    expect(result).toEqual({
      user: { id: "user-1", email: "vaibhav@example.com" },
    })
    expect(JSON.stringify(result)).not.toContain("passwordHash")
    expect(JSON.stringify(result)).not.toContain("correct-horse")
  })

  it("returns the same generic failure for an unknown email and a wrong password", async () => {
    const unknown = new AuthService(
      repository({ findEmailIdentity: vi.fn().mockResolvedValue(null) }),
      hasher,
    )
    const wrong = new AuthService(
      repository({
        findEmailIdentity: vi.fn().mockResolvedValue({
          userId: "user-1",
          email: "vaibhav@example.com",
          passwordHash: "hashed:correct-horse",
        }),
      }),
      hasher,
    )

    const unknownError = await unknown
      .loginWithEmail({ email: "missing@example.com", password: "correct-horse" })
      .catch((error: unknown) => error)
    const wrongError = await wrong
      .loginWithEmail({ email: "vaibhav@example.com", password: "other-horse" })
      .catch((error: unknown) => error)

    expect(unknownError).toBeInstanceOf(InvalidCredentialsError)
    expect(wrongError).toBeInstanceOf(InvalidCredentialsError)
    expect((unknownError as Error).message).toBe((wrongError as Error).message)
    expect((unknownError as Error).message).toBe("Invalid email or password.")
  })
})
