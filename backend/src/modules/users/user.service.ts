import { UserRepository } from "./user.repository.js"
import type { UpsertTelegramUserInput } from "./user.types.js"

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
}
