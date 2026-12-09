import type { PrismaClient } from "../../generated/prisma/client.js"

import { EmailAlreadyRegisteredError, GoogleAccountExistsError } from "./auth.errors.js"

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  )
}

export class AuthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findEmailIdentityByUserId(userId: string) {
    return this.prisma.authIdentity.findFirst({
      where: {
        userId,
        provider: "EMAIL",
      },
    })
  }

  findGoogleIdentity(providerAccountId: string) {
    return this.prisma.authIdentity.findUnique({
      where: {
        provider_providerAccountId: {
          provider: "GOOGLE",
          providerAccountId,
        },
      },
    })
  }

  findIdentityByEmail(email: string) {
    return this.prisma.authIdentity.findFirst({
      where: { email },
    })
  }

  findEmailIdentity(providerAccountId: string) {
    return this.prisma.authIdentity.findUnique({
      where: {
        provider_providerAccountId: {
          provider: "EMAIL",
          providerAccountId,
        },
      },
    })
  }

  async createEmailUser(input: { email: string; passwordHash: string }) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({ data: {} })
        const identity = await tx.authIdentity.create({
          data: {
            userId: user.id,
            provider: "EMAIL",
            providerAccountId: input.email,
            email: input.email,
            passwordHash: input.passwordHash,
          },
        })

        return { user, identity }
      })
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new EmailAlreadyRegisteredError()
      }

      throw error
    }
  }

  /** The name the person typed in Settings: kept whole, as they wrote it. */
  async setName(userId: string, name: string | null) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { firstName: name, lastName: null },
    })
  }

  /** Fills in a name from the sign-in provider, never over one already there. */
  async fillName(userId: string, firstName: string | null, lastName: string | null) {
    if (!firstName) return
    await this.prisma.user.updateMany({
      where: { id: userId, firstName: null },
      data: { firstName, lastName },
    })
  }

  async createGoogleUser(input: {
    providerAccountId: string
    email: string
    firstName?: string | null
    lastName?: string | null
  }) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const existingEmail = await tx.authIdentity.findFirst({
          where: { email: input.email },
        })

        if (existingEmail) {
          throw new GoogleAccountExistsError()
        }

        const user = await tx.user.create({
          data: { firstName: input.firstName ?? null, lastName: input.lastName ?? null },
        })
        const identity = await tx.authIdentity.create({
          data: {
            userId: user.id,
            provider: "GOOGLE",
            providerAccountId: input.providerAccountId,
            email: input.email,
            passwordHash: null,
          },
        })

        return { user, identity }
      })
    } catch (error) {
      if (error instanceof GoogleAccountExistsError) {
        throw error
      }

      if (isUniqueViolation(error)) {
        const existing = await this.findGoogleIdentity(input.providerAccountId)
        if (existing) {
          return {
            user: { id: existing.userId },
            identity: existing,
          }
        }

        throw new GoogleAccountExistsError()
      }

      throw error
    }
  }
}
