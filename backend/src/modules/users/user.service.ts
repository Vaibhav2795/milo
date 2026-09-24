import { UserRepository } from "./user.repository.js"
import type { PreferredLanguage, UpsertTelegramUserInput } from "./user.types.js"

export class UserService {
  constructor(private readonly userRepository: UserRepository) {}

  async getOrCreateTelegramUser(input: UpsertTelegramUserInput) {
    const existingUser = await this.userRepository.findByTelegramUserId(
      input.telegramUserId,
    )

    if (existingUser) {
      return this.userRepository.updateTelegramUser(existingUser.id, input)
    }

    return this.userRepository.createTelegramUser(input)
  }

  async getUserById(id: string) {
    return this.userRepository.findById(id)
  }

  async updatePreferredLanguage(id: string, preferredLanguage: PreferredLanguage) {
    return this.userRepository.updatePreferredLanguage(id, preferredLanguage)
  }
}
