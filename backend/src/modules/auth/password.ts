import argon2 from "argon2"

export interface PasswordHasher {
  hashPassword(password: string): Promise<string>
  verifyPassword(password: string, passwordHash: string): Promise<boolean>
}

export const passwordHasher: PasswordHasher = {
  hashPassword(password: string) {
    return argon2.hash(password, { type: argon2.argon2id })
  },

  verifyPassword(password: string, passwordHash: string) {
    return argon2.verify(passwordHash, password)
  },
}
