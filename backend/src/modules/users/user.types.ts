import type { User, UserLanguage } from "../../generated/prisma/client.js"

export type { User, UserLanguage }

export interface UpsertTelegramUserInput {
  telegramUserId: string
  telegramUsername?: string | null
  firstName?: string | null
  lastName?: string | null
}
