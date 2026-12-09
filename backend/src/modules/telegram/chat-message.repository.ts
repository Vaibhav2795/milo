import type { PrismaClient } from "../../generated/prisma/client.js"

function isPrismaUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  )
}

export class ChatMessageRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Persists an inbound Telegram user message.
   * Returns `created: false` when `(source, externalMessageId)` already exists,
   * so callers can skip re-processing without throwing.
   */
  async createUserMessage(params: {
    userId: string
    externalMessageId: string
    content: string
  }) {
    try {
      const message = await this.prisma.chatMessage.create({
        data: {
          userId: params.userId,
          role: "USER",
          content: params.content,
          source: "TELEGRAM",
          externalMessageId: params.externalMessageId,
        },
      })

      return {
        created: true as const,
        message,
      }
    } catch (error) {
      if (!isPrismaUniqueConstraintError(error)) {
        throw error
      }

      const existing = await this.prisma.chatMessage.findUnique({
        where: {
          source_externalMessageId: {
            source: "TELEGRAM",
            externalMessageId: params.externalMessageId,
          },
        },
      })

      if (!existing) {
        throw error
      }

      return {
        created: false as const,
        message: existing,
      }
    }
  }

  /** Milo's reply, with its cards (draft ids, lists) and language, like the web chat stores it. */
  async createAssistantMessage(params: { userId: string; content: string; language?: string; parts?: unknown[] }) {
    return this.prisma.chatMessage.create({
      data: {
        userId: params.userId,
        role: "ASSISTANT",
        content: params.content,
        source: "TELEGRAM",
        ...(params.language && { language: params.language }),
        ...(params.parts && params.parts.length > 0 && { parts: params.parts as never }),
      },
    })
  }
}
