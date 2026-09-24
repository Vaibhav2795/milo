import type { PrismaClient } from "../../generated/prisma/client.js"
import type { PreferredLanguage, UpsertTelegramUserInput } from "./user.types.js"

export class UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
    })
  }

  async findByTelegramUserId(telegramUserId: string) {
    return this.prisma.user.findUnique({
      where: {
        telegramUserId,
      },
    })
  }

  async createTelegramUser(input: UpsertTelegramUserInput) {
    return this.prisma.user.create({
      data: {
        telegramUserId: input.telegramUserId,
        telegramUsername: input.telegramUsername ?? null,
        firstName: input.firstName ?? null,
        lastName: input.lastName ?? null,
      },
    })
  }

  async updateTelegramUser(id: string, input: UpsertTelegramUserInput) {
    return this.prisma.user.update({
      where: {
        id,
      },
      data: {
        telegramUsername: input.telegramUsername ?? null,
        firstName: input.firstName ?? null,
        lastName: input.lastName ?? null,
      },
    })
  }

  async updatePreferredLanguage(id: string, preferredLanguage: PreferredLanguage) {
    return this.prisma.user.update({
      where: {
        id,
      },
      data: {
        preferredLanguage,
      },
    })
  }
}
