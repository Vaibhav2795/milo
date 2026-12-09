import type { PrismaClient } from "../../generated/prisma/client.js"

import type { AuthenticatedUser } from "./auth.types.js"
import { generateSessionToken, hashSessionToken } from "./session-token.js"

const DAY_MS = 24 * 60 * 60 * 1000

export class SessionService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly ttlDays: number,
  ) {}

  async createSession(userId: string) {
    const token = generateSessionToken()
    const expiresAt = new Date(Date.now() + this.ttlDays * DAY_MS)

    await this.prisma.session.create({
      data: {
        userId,
        tokenHash: hashSessionToken(token),
        expiresAt,
      },
    })

    return { token, expiresAt }
  }

  async getSessionByToken(token: string) {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashSessionToken(token) },
    })

    if (!session || !isActiveSession(session)) {
      return null
    }

    return session
  }

  async resolveAuthenticatedUser(token: string): Promise<AuthenticatedUser | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashSessionToken(token) },
      select: {
        revokedAt: true,
        expiresAt: true,
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            authIdentities: {
              where: { email: { not: null } },
              select: { email: true },
              take: 1,
            },
          },
        },
      },
    })

    const email = session?.user.authIdentities[0]?.email

    if (!session || !isActiveSession(session) || !email) {
      return null
    }

    return {
      id: session.user.id,
      email,
      name: fullName(session.user.firstName, session.user.lastName),
    }
  }

  async revokeSession(token: string) {
    await this.prisma.session.updateMany({
      where: {
        tokenHash: hashSessionToken(token),
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    })
  }

  async revokeAllUserSessions(userId: string) {
    await this.prisma.session.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    })
  }
}

function isActiveSession(session: { revokedAt: Date | null; expiresAt: Date }) {
  return session.revokedAt === null && session.expiresAt.getTime() > Date.now()
}

export function fullName(first: string | null | undefined, last: string | null | undefined): string | null {
  const name = [first, last].map((part) => part?.trim()).filter(Boolean).join(" ")
  return name || null
}
