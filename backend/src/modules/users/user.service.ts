import { UserRepository } from "./user.repository.js"
import type { PreferredLanguage, UpsertTelegramUserInput } from "./user.types.js"
import type { ChannelIdentityRepository } from "../identity/channel-identity.repository.js"

export class UserService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly channelIdentities?: Pick<ChannelIdentityRepository, "findByChannelAndExternalUserId">,
  ) {}

  async resolveTelegramUser(input: UpsertTelegramUserInput) {
    // ChannelIdentity is the connected Telegram account. Legacy users that only
    // have User.telegramUserId keep working. Unknown Telegram identities do not
    // create a User or a new telegramUserId.
    const linked = this.channelIdentities
      ? await this.channelIdentities.findByChannelAndExternalUserId("TELEGRAM", input.telegramUserId)
      : null

    if (linked) {
      const linkedUser = await this.userRepository.findById(linked.userId)
      if (linkedUser) return linkedUser
    }

    const existingUser = await this.userRepository.findByTelegramUserId(
      input.telegramUserId,
    )

    if (existingUser) {
      return this.userRepository.updateTelegramUser(existingUser.id, input)
    }

    return null
  }

  async getUserById(id: string) {
    return this.userRepository.findById(id)
  }

  async updatePreferredLanguage(id: string, preferredLanguage: PreferredLanguage) {
    return this.userRepository.updatePreferredLanguage(id, preferredLanguage)
  }
}
