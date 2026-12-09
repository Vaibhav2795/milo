import { describe, expect, it } from "vitest"

import { passwordHasher } from "../src/modules/auth/password.js"

describe("password hashing", () => {
  it("returns a hash that is not the plaintext password", async () => {
    const hash = await passwordHasher.hashPassword("correct-horse")

    expect(hash).not.toBe("correct-horse")
    expect(hash.startsWith("$argon2id$")).toBe(true)
  })

  it("verifies the same password and rejects a different one", async () => {
    const hash = await passwordHasher.hashPassword("correct-horse")

    await expect(passwordHasher.verifyPassword("correct-horse", hash)).resolves.toBe(true)
    await expect(passwordHasher.verifyPassword("wrong-horse", hash)).resolves.toBe(false)
  })

  it("salts hashes so the same password does not produce the same hash", async () => {
    const first = await passwordHasher.hashPassword("correct-horse")
    const second = await passwordHasher.hashPassword("correct-horse")

    expect(first).not.toBe(second)
    await expect(passwordHasher.verifyPassword("correct-horse", first)).resolves.toBe(true)
    await expect(passwordHasher.verifyPassword("correct-horse", second)).resolves.toBe(true)
  })
})
