import { describe, expect, it, vi } from "vitest"

import { EmailAlreadyRegisteredError, GoogleAccountExistsError } from "../src/modules/auth/auth.errors.js"
import { AuthRepository } from "../src/modules/auth/auth.repository.js"

describe("AuthRepository email registration", () => {
  it("creates the user and email identity in one transaction", async () => {
    const tx = {
      user: {
        create: vi.fn().mockResolvedValue({ id: "user-1" }),
      },
      authIdentity: {
        create: vi.fn().mockResolvedValue({ id: "identity-1", userId: "user-1" }),
      },
    }
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)),
    }
    const repository = new AuthRepository(prisma as never)

    await repository.createEmailUser({
      email: "vaibhav@example.com",
      passwordHash: "hashed:correct-horse",
    })

    expect(prisma.$transaction).toHaveBeenCalledOnce()
    expect(tx.user.create).toHaveBeenCalledWith({ data: {} })
    expect(tx.authIdentity.create).toHaveBeenCalledWith({
      data: {
        userId: "user-1",
        provider: "EMAIL",
        providerAccountId: "vaibhav@example.com",
        email: "vaibhav@example.com",
        passwordHash: "hashed:correct-horse",
      },
    })
  })

  it("rolls the transaction back into a registration conflict when the email is taken", async () => {
    const prisma = {
      $transaction: vi.fn().mockRejectedValue({ code: "P2002" }),
    }
    const repository = new AuthRepository(prisma as never)

    await expect(
      repository.createEmailUser({
        email: "vaibhav@example.com",
        passwordHash: "hashed:correct-horse",
      }),
    ).rejects.toBeInstanceOf(EmailAlreadyRegisteredError)
  })

  it("creates a Google identity without a password hash", async () => {
    const tx = {
      user: { create: vi.fn().mockResolvedValue({ id: "user-1" }) },
      authIdentity: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "identity-1", userId: "user-1" }),
      },
    }
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)),
    }
    const repository = new AuthRepository(prisma as never)

    await repository.createGoogleUser({
      providerAccountId: "google-subject-123",
      email: "user@example.com",
    })

    expect(tx.authIdentity.create).toHaveBeenCalledWith({
      data: {
        userId: "user-1",
        provider: "GOOGLE",
        providerAccountId: "google-subject-123",
        email: "user@example.com",
        passwordHash: null,
      },
    })
  })

  it("does not create a second user when the email already exists", async () => {
    const tx = {
      user: { create: vi.fn() },
      authIdentity: {
        findFirst: vi.fn().mockResolvedValue({ id: "email-identity" }),
        create: vi.fn(),
      },
    }
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)),
    }
    const repository = new AuthRepository(prisma as never)

    await expect(
      repository.createGoogleUser({
        providerAccountId: "google-subject-123",
        email: "user@example.com",
      }),
    ).rejects.toBeInstanceOf(GoogleAccountExistsError)
    expect(tx.user.create).not.toHaveBeenCalled()
  })
})
