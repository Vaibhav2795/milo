import { beforeEach, describe, expect, it, vi } from "vitest"

import { PreferencesUserNotFoundError } from "../src/modules/preferences/preferences.errors.js"
import { PreferencesService } from "../src/modules/preferences/preferences.service.js"
import type { PreferencesRepository } from "../src/modules/preferences/preferences.repository.js"
import type { UserRepository } from "../src/modules/users/user.repository.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b7e1c2d3-4f5a-6789-abcd-ef0123456789"

const defaults = {
  language: "HINGLISH" as const,
  currency: "INR",
  timezone: "Asia/Kolkata",
}

describe("PreferencesService", () => {
  let repository: {
    upsertDefaults: ReturnType<typeof vi.fn>
    update: ReturnType<typeof vi.fn>
  }
  let userRepository: {
    findById: ReturnType<typeof vi.fn>
  }
  let service: PreferencesService

  beforeEach(() => {
    repository = {
      upsertDefaults: vi.fn().mockResolvedValue(defaults),
      update: vi.fn(),
    }
    userRepository = {
      findById: vi.fn().mockResolvedValue({ id: userId }),
    }
    service = new PreferencesService(
      repository as unknown as PreferencesRepository,
      userRepository as unknown as UserRepository,
    )
  })

  it("creates default preferences", async () => {
    const result = await service.getOrCreate(userId)

    expect(repository.upsertDefaults).toHaveBeenCalledWith(userId)
    expect(result).toEqual(defaults)
  })

  it("returns existing preferences", async () => {
    repository.upsertDefaults.mockResolvedValue({
      language: "HINDI",
      currency: "INR",
      timezone: "Asia/Kolkata",
    })

    await expect(service.getOrCreate(userId)).resolves.toEqual({
      language: "HINDI",
      currency: "INR",
      timezone: "Asia/Kolkata",
    })
  })

  it("creates defaults when a record is missing", async () => {
    await service.getOrCreate(userId)

    expect(repository.upsertDefaults).toHaveBeenCalledTimes(1)
    expect(repository.upsertDefaults).toHaveBeenCalledWith(userId)
  })

  it("patches only the language", async () => {
    repository.update.mockResolvedValue({ ...defaults, language: "ENGLISH" })

    const result = await service.update(userId, { language: "ENGLISH" })

    expect(repository.update).toHaveBeenCalledWith(userId, { language: "ENGLISH" })
    expect(result.language).toBe("ENGLISH")
    expect(result.currency).toBe("INR")
  })

  it("patches currency and timezone independently", async () => {
    repository.update.mockResolvedValueOnce({ ...defaults, currency: "USD" })
    repository.update.mockResolvedValueOnce({
      ...defaults,
      timezone: "America/New_York",
    })

    await service.update(userId, { currency: "USD" })
    await service.update(userId, { timezone: "America/New_York" })

    expect(repository.update).toHaveBeenNthCalledWith(1, userId, { currency: "USD" })
    expect(repository.update).toHaveBeenNthCalledWith(2, userId, {
      timezone: "America/New_York",
    })
  })

  it("keeps preferences isolated by user", async () => {
    userRepository.findById.mockImplementation(async (id: string) => ({ id }))

    await service.getOrCreate(otherUserId)

    expect(userRepository.findById).toHaveBeenCalledWith(otherUserId)
    expect(repository.upsertDefaults).toHaveBeenCalledWith(otherUserId)
    expect(repository.upsertDefaults).not.toHaveBeenCalledWith(userId)
  })

  it("uses upsert so a second read does not create a duplicate", async () => {
    await service.getOrCreate(userId)
    await service.getOrCreate(userId)

    expect(repository.upsertDefaults).toHaveBeenCalledTimes(2)
    expect(repository.upsertDefaults).toHaveBeenNthCalledWith(1, userId)
    expect(repository.upsertDefaults).toHaveBeenNthCalledWith(2, userId)
  })

  it("returns 404 when the user does not exist", async () => {
    userRepository.findById.mockResolvedValue(null)

    await expect(service.getOrCreate(userId)).rejects.toBeInstanceOf(
      PreferencesUserNotFoundError,
    )
    expect(repository.upsertDefaults).not.toHaveBeenCalled()
  })
})
