import type { UserRepository } from "../users/user.repository.js"
import { PreferencesUserNotFoundError } from "./preferences.errors.js"
import type { PreferencesRepository } from "./preferences.repository.js"
import type { UpdatePreferencesInput, UserPreferences } from "./preferences.types.js"

export class PreferencesService {
  constructor(
    private readonly preferencesRepository: PreferencesRepository,
    private readonly userRepository: UserRepository,
  ) {}

  async find(userId: string): Promise<UserPreferences | null> {
    return this.preferencesRepository.findByUserId(userId)
  }

  async getOrCreate(userId: string): Promise<UserPreferences> {
    await this.requireUser(userId)

    return this.preferencesRepository.upsertDefaults(userId)
  }

  async update(userId: string, input: UpdatePreferencesInput): Promise<UserPreferences> {
    await this.getOrCreate(userId)

    return this.preferencesRepository.update(userId, input)
  }

  private async requireUser(userId: string) {
    const user = await this.userRepository.findById(userId)

    if (!user) {
      throw new PreferencesUserNotFoundError()
    }
  }
}
