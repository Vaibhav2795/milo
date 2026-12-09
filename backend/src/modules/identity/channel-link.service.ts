import { Prisma } from "../../generated/prisma/client.js"

import type { ChannelIdentityRepository } from "./channel-identity.repository.js"
import {
  ChannelOwnedByAnotherUserError,
  UserChannelAlreadyLinkedError,
} from "./channel-link.errors.js"
import type { LinkTelegramInput, LinkWhatsAppInput } from "./channel-link.schemas.js"

type ChannelName = "Telegram" | "WhatsApp"
type Channel = "TELEGRAM" | "WHATSAPP"

export type ChannelConnection =
  | { connected: false }
  | { connected: true; username?: string }

export type LinkedChannels = {
  telegram: ChannelConnection
  whatsapp: ChannelConnection
}

/**
 * TODO: Direct externalUserId linking is a temporary internal contract.
 * Knowing a Telegram or WhatsApp id is not proof of ownership.
 * Production linking must require a challenge the user completes inside
 * that provider (web challenge, then webhook verification) before a
 * ChannelIdentity is created. Do not expose this method as an
 * unrestricted public linking mechanism.
 */
export class ChannelLinkService {
  constructor(private readonly identities: ChannelIdentityRepository) {}

  async getLinkedChannels(userId: string): Promise<LinkedChannels> {
    const records = await this.identities.findByUser(userId)
    const telegram = records.find((record) => record.channel === "TELEGRAM")
    const whatsapp = records.find((record) => record.channel === "WHATSAPP")

    return {
      telegram: telegramStatus(telegram?.username),
      whatsapp: whatsapp ? { connected: true } : { connected: false },
    }
  }

  async linkTelegram(userId: string, input: LinkTelegramInput) {
    return this.link(userId, "TELEGRAM", "Telegram", input.externalUserId, {
      username: input.username ?? null,
      displayName: displayName(input.firstName, input.lastName),
      metadata: profileMetadata(input.firstName, input.lastName),
    })
  }

  async unlinkTelegram(userId: string) {
    await this.identities.deleteByUserAndChannel(userId, "TELEGRAM")
  }

  // WhatsApp is a channel on an existing web user. This never creates a User.
  async linkWhatsApp(userId: string, input: LinkWhatsAppInput) {
    return this.link(userId, "WHATSAPP", "WhatsApp", input.externalUserId, {
      username: null,
      displayName: null,
      metadata: null,
    })
  }

  async unlinkWhatsApp(userId: string) {
    await this.identities.deleteByUserAndChannel(userId, "WHATSAPP")
  }

  private async link(
    userId: string,
    channel: Channel,
    label: ChannelName,
    externalUserId: string,
    profile: {
      username: string | null
      displayName: string | null
      metadata: Prisma.InputJsonValue | null
    },
  ) {
    const existingExternal = await this.identities.findByChannelAndExternalUserId(channel, externalUserId)

    if (existingExternal) {
      if (existingExternal.userId !== userId) {
        throw new ChannelOwnedByAnotherUserError(label)
      }

      return { created: false as const }
    }

    const existingForUser = await this.identities.findByUserAndChannel(userId, channel)

    if (existingForUser) {
      throw new UserChannelAlreadyLinkedError(label)
    }

    try {
      await this.identities.create({
        userId,
        channel,
        externalUserId,
        username: profile.username,
        displayName: profile.displayName,
        metadata: profile.metadata,
      })
    } catch (error) {
      if (!isUniqueViolation(error)) throw error

      const raced = await this.identities.findByChannelAndExternalUserId(channel, externalUserId)

      if (raced?.userId === userId) return { created: false as const }
      if (raced) throw new ChannelOwnedByAnotherUserError(label)

      throw new UserChannelAlreadyLinkedError(label)
    }

    return { created: true as const }
  }
}

function telegramStatus(username: string | null | undefined): ChannelConnection {
  if (username === undefined) return { connected: false }
  if (username) return { connected: true, username }
  return { connected: true }
}

function displayName(firstName?: string, lastName?: string) {
  const name = [firstName, lastName].filter(Boolean).join(" ").trim()
  return name || null
}

function profileMetadata(firstName?: string, lastName?: string): Prisma.InputJsonValue | null {
  if (!firstName && !lastName) return null
  return {
    ...(firstName ? { firstName } : {}),
    ...(lastName ? { lastName } : {}),
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
}
