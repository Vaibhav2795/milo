import type { PrismaClient } from "../../generated/prisma/client.js"

export class TelegramUpdateRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByUpdateId(updateId: bigint) {
    return this.prisma.telegramUpdate.findUnique({
      where: { updateId },
    })
  }

  async createReceived(updateId: bigint) {
    return this.prisma.telegramUpdate.create({
      data: {
        updateId,
        status: "RECEIVED",
      },
    })
  }

  async markProcessed(id: string) {
    return this.prisma.telegramUpdate.update({
      where: { id },
      data: {
        status: "PROCESSED",
        processedAt: new Date(),
      },
    })
  }

  async markFailed(id: string) {
    return this.prisma.telegramUpdate.update({
      where: { id },
      data: {
        status: "FAILED",
      },
    })
  }
}
