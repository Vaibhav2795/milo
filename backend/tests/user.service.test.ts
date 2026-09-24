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
})
