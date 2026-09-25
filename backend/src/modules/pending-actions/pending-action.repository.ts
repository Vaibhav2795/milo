import type { PendingActionType, Prisma } from "../../generated/prisma/client.js"
import type { PrismaClient } from "../../generated/prisma/client.js"
import type { DisambiguationPayload, GoalPendingType } from "./pending-action.types.js"

export class PendingActionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async upsert(input: {
    userId: string
    source: string
    chatId: string
    payload: DisambiguationPayload
    expiresAt: Date
  }) {
    return this.prisma.pendingAction.upsert({
      where: {
        userId_chatId_type: {
          userId: input.userId,
          chatId: input.chatId,
          type: "TRANSACTION_DISAMBIGUATION",
        },
      },
      create: {
        userId: input.userId,
        source: input.source,
        chatId: input.chatId,
        type: "TRANSACTION_DISAMBIGUATION",
        payload: input.payload as unknown as Prisma.InputJsonValue,
        expiresAt: input.expiresAt,
      },
      update: {
        source: input.source,
        payload: input.payload as unknown as Prisma.InputJsonValue,
        expiresAt: input.expiresAt,
      },
    })
  }

  async findActive(userId: string, chatId: string) {
    return this.prisma.pendingAction.findUnique({
      where: {
        userId_chatId_type: {
          userId,
          chatId,
          type: "TRANSACTION_DISAMBIGUATION",
        },
      },
    })
  }

  async deleteActive(userId: string, chatId: string) {
    await this.prisma.pendingAction.deleteMany({
      where: {
        userId,
        chatId,
        type: "TRANSACTION_DISAMBIGUATION",
      },
    })
  }

  async upsertTyped(input: {
    userId: string
    source: string
    chatId: string
    type: GoalPendingType
    payload: Prisma.InputJsonValue
    expiresAt: Date
  }) {
    return this.prisma.pendingAction.upsert({
      where: {
        userId_chatId_type: {
          userId: input.userId,
          chatId: input.chatId,
          type: input.type,
        },
      },
      create: {
        userId: input.userId,
        source: input.source,
        chatId: input.chatId,
        type: input.type,
        payload: input.payload,
        expiresAt: input.expiresAt,
      },
      update: {
        source: input.source,
        payload: input.payload,
        expiresAt: input.expiresAt,
      },
    })
  }

  async findActiveTyped(userId: string, chatId: string, type: PendingActionType) {
    return this.prisma.pendingAction.findUnique({
      where: {
        userId_chatId_type: { userId, chatId, type },
      },
    })
  }

  async deleteTyped(userId: string, chatId: string, type: PendingActionType) {
    await this.prisma.pendingAction.deleteMany({
      where: { userId, chatId, type },
    })
  }
}
