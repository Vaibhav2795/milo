import type { Prisma } from "../../generated/prisma/client.js"

import type { PendingActionRepository } from "./pending-action.repository.js"
import type {
  DisambiguationPayload,
  GoalPendingType,
  PendingActionRecord,
} from "./pending-action.types.js"

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000

export class PendingActionService {
  constructor(private readonly pendingActionRepository: PendingActionRepository) {}

  async save(input: {
    userId: string
    chatId: string
    payload: DisambiguationPayload
  }): Promise<void> {
    await this.pendingActionRepository.upsert({
      userId: input.userId,
      chatId: input.chatId,
      source: "TELEGRAM",
      payload: input.payload,
      expiresAt: new Date(Date.now() + FIFTEEN_MINUTES_MS),
    })
  }

  async getActive(userId: string, chatId: string): Promise<PendingActionRecord | null> {
    const record = await this.pendingActionRepository.findActive(userId, chatId)

    if (!record) {
      return null
    }

    if (record.expiresAt.getTime() <= Date.now()) {
      await this.pendingActionRepository.deleteActive(userId, chatId)
      return null
    }

    return {
      id: record.id,
      userId: record.userId,
      source: record.source,
      chatId: record.chatId,
      type: "TRANSACTION_DISAMBIGUATION",
      payload: record.payload as DisambiguationPayload,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
    }
  }

  async clear(userId: string, chatId: string): Promise<void> {
    await this.pendingActionRepository.deleteActive(userId, chatId)
  }

  async saveGoal(input: {
    userId: string
    chatId: string
    type: GoalPendingType
    payload: Prisma.InputJsonValue
  }): Promise<void> {
    await this.pendingActionRepository.upsertTyped({
      userId: input.userId,
      chatId: input.chatId,
      source: "TELEGRAM",
      type: input.type,
      payload: input.payload,
      expiresAt: new Date(Date.now() + FIFTEEN_MINUTES_MS),
    })
  }

  async getActiveGoal(userId: string, chatId: string, type: GoalPendingType) {
    const record = await this.pendingActionRepository.findActiveTyped(userId, chatId, type)

    if (!record) {
      return null
    }

    if (record.expiresAt.getTime() <= Date.now()) {
      await this.pendingActionRepository.deleteTyped(userId, chatId, type)
      return null
    }

    return record
  }

  async clearGoal(userId: string, chatId: string, type: GoalPendingType): Promise<void> {
    await this.pendingActionRepository.deleteTyped(userId, chatId, type)
  }
}
