import type { PrismaClient } from "../../generated/prisma/client.js"

import type { UpdatePreferencesInput, UserPreferences } from "./preferences.types.js"

function toPreferences(record: {
  language: UserPreferences["language"]
  currency: string
  timezone: string
}): UserPreferences {
  return {
    language: record.language,
    currency: record.currency,
    timezone: record.timezone,
  }
}

export class PreferencesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByUserId(userId: string): Promise<UserPreferences | null> {
    const record = await this.prisma.userPreference.findUnique({
      where: { userId },
    })

    return record ? toPreferences(record) : null
  }

  async upsertDefaults(userId: string): Promise<UserPreferences> {
    const record = await this.prisma.userPreference.upsert({
      where: { userId },
      create: { userId },
      update: {},
    })

    return toPreferences(record)
  }

  async update(userId: string, input: UpdatePreferencesInput): Promise<UserPreferences> {
    const record = await this.prisma.userPreference.update({
      where: { userId },
      data: {
        ...(input.language !== undefined && { language: input.language }),
        ...(input.currency !== undefined && { currency: input.currency }),
        ...(input.timezone !== undefined && { timezone: input.timezone }),
      },
    })

    return toPreferences(record)
  }
}
