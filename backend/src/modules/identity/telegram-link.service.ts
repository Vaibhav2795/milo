import { createHash, randomBytes } from "node:crypto"

import { Prisma, type PrismaClient } from "../../generated/prisma/client.js"

import { UserChannelAlreadyLinkedError } from "./channel-link.errors.js"

const MINUTE_MS = 60 * 1000

export type TelegramLinkProfile = {
  telegramUserId: string
  telegramUsername?: string | null
  firstName?: string | null
  lastName?: string | null
}

export type TelegramLinkStatus =
  | "linked"
  | "already_connected"
  | "owned_by_another_user"
  | "expired"
  | "used"
  | "invalid"

const REPLIES: Record<TelegramLinkStatus, string> = {
  linked: "Telegram connected to your Milo account.",
  already_connected: "Telegram is already connected to your Milo account.",
  owned_by_another_user: "This Telegram account is already connected to another Milo account.",
  expired: "That linking code has expired. Please start again from Milo.",
  used: "That linking code has already been used.",
  invalid: "That linking code is invalid.",
}

export class TelegramLinkService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly ttlMinutes: number,
  ) {}

  async createChallenge(userId: string) {
    const existing = await this.prisma.channelIdentity.findUnique({
      where: { userId_channel: { userId, channel: "TELEGRAM" } },
    })

    if (existing) {
      throw new UserChannelAlreadyLinkedError("Telegram")
    }

    const challenge = randomBytes(32).toString("base64url")
    const expiresAt = new Date(Date.now() + this.ttlMinutes * MINUTE_MS)

    await this.prisma.telegramLinkChallenge.create({
      data: {
        userId,
        tokenHash: hashChallenge(challenge),
        expiresAt,
      },
    })

    return { challenge, expiresAt }
  }

  async verifyAndConsumeChallenge(token: string, profile: TelegramLinkProfile): Promise<TelegramLinkStatus> {
    const tokenHash = hashChallenge(token)

    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.telegramLinkChallenge.updateMany({
        where: {
          tokenHash,
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { usedAt: new Date() },
      })

      if (claimed.count !== 1) {
        const existing = await tx.telegramLinkChallenge.findUnique({ where: { tokenHash } })

        if (!existing) return "invalid"
        if (existing.usedAt) return "used"
        return "expired"
      }

      const challenge = await tx.telegramLinkChallenge.findUnique({ where: { tokenHash } })

      if (!challenge) return "invalid"

      const linkedTelegram = await tx.channelIdentity.findUnique({
        where: {
          channel_externalUserId: {
            channel: "TELEGRAM",
            externalUserId: profile.telegramUserId,
          },
        },
      })

      if (linkedTelegram) {
        return linkedTelegram.userId === challenge.userId ? "already_connected" : "owned_by_another_user"
      }

      const legacyUser = await tx.user.findUnique({
        where: { telegramUserId: profile.telegramUserId },
      })

      if (legacyUser && legacyUser.id !== challenge.userId) {
        return "owned_by_another_user"
      }

      const userTelegram = await tx.channelIdentity.findUnique({
        where: { userId_channel: { userId: challenge.userId, channel: "TELEGRAM" } },
      })

      if (userTelegram) {
        return "already_connected"
      }

      try {
        await tx.channelIdentity.create({
          data: {
            userId: challenge.userId,
            channel: "TELEGRAM",
            externalUserId: profile.telegramUserId,
            username: profile.telegramUsername ?? null,
            displayName: displayName(profile.firstName, profile.lastName),
            metadata: profileMetadata(profile.firstName, profile.lastName) ?? undefined,
          },
        })
      } catch (error) {
        if (!isUniqueViolation(error)) throw error

        const raced = await tx.channelIdentity.findUnique({
          where: {
            channel_externalUserId: {
              channel: "TELEGRAM",
              externalUserId: profile.telegramUserId,
            },
          },
        })

        return raced?.userId === challenge.userId ? "already_connected" : "owned_by_another_user"
      }

      return "linked"
    })
  }

  async replyForChallenge(token: string, profile: TelegramLinkProfile) {
    const status = await this.verifyAndConsumeChallenge(token, profile)
    return REPLIES[status]
  }
}

function hashChallenge(token: string) {
  return createHash("sha256").update(token).digest("hex")
}

function displayName(firstName?: string | null, lastName?: string | null) {
  const name = [firstName, lastName].filter(Boolean).join(" ").trim()
  return name || null
}

function profileMetadata(firstName?: string | null, lastName?: string | null): Prisma.InputJsonValue | null {
  if (!firstName && !lastName) return null
  return {
    ...(firstName ? { firstName } : {}),
    ...(lastName ? { lastName } : {}),
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
}
