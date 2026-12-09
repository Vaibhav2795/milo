import { describe, expect, it, vi } from "vitest"

import { UserService } from "../src/modules/users/user.service.js"
import type { UserRepository } from "../src/modules/users/user.repository.js"

describe("UserService preferredLanguage", () => {
  it("stores ENGLISH, HINDI, and HINGLISH", async () => {
    const updatePreferredLanguage = vi.fn().mockResolvedValue({ id: "user-1" })
    const service = new UserService({
      updatePreferredLanguage,
    } as unknown as UserRepository)

    await service.updatePreferredLanguage("user-1", "ENGLISH")
    await service.updatePreferredLanguage("user-1", "HINDI")
    await service.updatePreferredLanguage("user-1", "HINGLISH")

    expect(updatePreferredLanguage).toHaveBeenNthCalledWith(1, "user-1", "ENGLISH")
    expect(updatePreferredLanguage).toHaveBeenNthCalledWith(2, "user-1", "HINDI")
    expect(updatePreferredLanguage).toHaveBeenNthCalledWith(3, "user-1", "HINGLISH")
  })

  it("uses a linked Telegram identity before creating a user", async () => {
    const findById = vi.fn().mockResolvedValue({ id: "linked-user" })
    const findByTelegramUserId = vi.fn()
    const createTelegramUser = vi.fn()
    const service = new UserService(
      { findById, findByTelegramUserId, createTelegramUser } as unknown as UserRepository,
      {
        findByChannelAndExternalUserId: vi.fn().mockResolvedValue({ userId: "linked-user" }),
      },
    )

    await expect(service.resolveTelegramUser({ telegramUserId: "123" })).resolves.toEqual({ id: "linked-user" })
    expect(findByTelegramUserId).not.toHaveBeenCalled()
    expect(createTelegramUser).not.toHaveBeenCalled()
  })

  it("returns an existing legacy Telegram user without creating another", async () => {
    const updateTelegramUser = vi.fn().mockResolvedValue({ id: "legacy-user", telegramUserId: "123" })
    const createTelegramUser = vi.fn()
    const service = new UserService(
      {
        findById: vi.fn(),
        findByTelegramUserId: vi.fn().mockResolvedValue({ id: "legacy-user", telegramUserId: "123" }),
        updateTelegramUser,
        createTelegramUser,
      } as unknown as UserRepository,
      { findByChannelAndExternalUserId: vi.fn().mockResolvedValue(null) },
    )

    await expect(service.resolveTelegramUser({ telegramUserId: "123", firstName: "Milo" })).resolves.toEqual({
      id: "legacy-user",
      telegramUserId: "123",
    })
    expect(updateTelegramUser).toHaveBeenCalledWith("legacy-user", { telegramUserId: "123", firstName: "Milo" })
    expect(createTelegramUser).not.toHaveBeenCalled()
  })

  it("does not create a user or telegramUserId for an unknown Telegram identity", async () => {
    const createTelegramUser = vi.fn()
    const service = new UserService(
      {
        findById: vi.fn(),
        findByTelegramUserId: vi.fn().mockResolvedValue(null),
        createTelegramUser,
      } as unknown as UserRepository,
      { findByChannelAndExternalUserId: vi.fn().mockResolvedValue(null) },
    )

    await expect(service.resolveTelegramUser({ telegramUserId: "999" })).resolves.toBeNull()
    expect(createTelegramUser).not.toHaveBeenCalled()
  })
})
