import type { IdentityChannel, Prisma, PrismaClient } from "../../generated/prisma/client.js"

export type ChannelIdentityRecord = {
  id: string
  userId: string
  channel: IdentityChannel
  externalUserId: string
  username: string | null
  displayName: string | null
}

export type CreateChannelIdentityInput = {
  userId: string
  channel: IdentityChannel
  externalUserId: string
  username?: string | null
  displayName?: string | null
  metadata?: Prisma.InputJsonValue | null
}

export class ChannelIdentityRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findByUserAndChannel(userId: string, channel: IdentityChannel) {
    return this.prisma.channelIdentity.findUnique({
      where: { userId_channel: { userId, channel } },
    })
  }

  findByChannelAndExternalUserId(channel: IdentityChannel, externalUserId: string) {
    return this.prisma.channelIdentity.findUnique({
      where: { channel_externalUserId: { channel, externalUserId } },
    })
  }

  findByUser(userId: string) {
    return this.prisma.channelIdentity.findMany({
      where: { userId },
    })
  }

  create(input: CreateChannelIdentityInput) {
    return this.prisma.channelIdentity.create({
      data: {
        userId: input.userId,
        channel: input.channel,
        externalUserId: input.externalUserId,
        username: input.username ?? null,
        displayName: input.displayName ?? null,
        metadata: input.metadata ?? undefined,
      },
    })
  }

  deleteByUserAndChannel(userId: string, channel: IdentityChannel) {
    return this.prisma.channelIdentity.deleteMany({
      where: { userId, channel },
    })
  }
}
