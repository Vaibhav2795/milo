import { createHash } from "node:crypto"
import { describe, expect, it, vi } from "vitest"

import { UserChannelAlreadyLinkedError } from "../src/modules/identity/channel-link.errors.js"
import { TelegramLinkService } from "../src/modules/identity/telegram-link.service.js"

const profile = {
  telegramUserId: "123456789",
  telegramUsername: "milo",
  firstName: "Milo",
  lastName: "User",
}

function hash(token: string) {
  return createHash("sha256").update(token).digest("hex")
}

describe("TelegramLinkService", () => {
  it("stores only the hash of a challenge for the authenticated user", async () => {
    const created: { data: { userId: string; tokenHash: string; expiresAt: Date } }[] = []
    const prisma = {
      channelIdentity: { findUnique: vi.fn().mockResolvedValue(null) },
      telegramLinkChallenge: {
        create: vi.fn(async (input: { data: { userId: string; tokenHash: string; expiresAt: Date } }) => {
          created.push(input)
          return input.data
        }),
      },
    }
    const service = new TelegramLinkService(prisma as never, 10)
    const before = Date.now()

    const result = await service.createChallenge("user-a")

    const row = created[0]?.data
    expect(row?.userId).toBe("user-a")
    expect(row?.tokenHash).toBe(hash(result.challenge))
    expect(row?.tokenHash).not.toBe(result.challenge)
    expect(JSON.stringify(row)).not.toContain(result.challenge)
    expect(result.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 10 * 60 * 1000 - 1000)
    expect(result.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 10 * 60 * 1000 + 1000)
  })

  it("rejects a new challenge when Telegram is already linked", async () => {
    const prisma = {
      channelIdentity: { findUnique: vi.fn().mockResolvedValue({ id: "existing" }) },
      telegramLinkChallenge: { create: vi.fn() },
    }
    const service = new TelegramLinkService(prisma as never, 10)

    await expect(service.createChallenge("user-a")).rejects.toBeInstanceOf(UserChannelAlreadyLinkedError)
    expect(prisma.telegramLinkChallenge.create).not.toHaveBeenCalled()
  })

  it("links Telegram once and rejects a second use", async () => {
    const challenges = new Map<string, { userId: string; usedAt: Date | null; expiresAt: Date }>()
    const identities: Array<{ userId: string; externalUserId: string }> = []
    const prisma = {
      $transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback(tx),
    }
    const tx = {
      telegramLinkChallenge: {
        updateMany: vi.fn(async ({ where }: { where: { tokenHash: string } }) => {
          const row = challenges.get(where.tokenHash)
          if (!row || row.usedAt || row.expiresAt <= new Date()) return { count: 0 }
          row.usedAt = new Date()
          return { count: 1 }
        }),
        findUnique: vi.fn(async ({ where }: { where: { tokenHash: string } }) => {
          const row = challenges.get(where.tokenHash)
          return row ? { ...row } : null
        }),
      },
      channelIdentity: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(async ({ data }: { data: { userId: string; externalUserId: string } }) => {
          identities.push(data)
          return data
        }),
      },
      user: { findUnique: vi.fn().mockResolvedValue(null) },
    }
    challenges.set(hash("raw-token"), {
      userId: "user-a",
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    })
    const service = new TelegramLinkService(prisma as never, 10)

    const [first, second] = await Promise.all([
      service.verifyAndConsumeChallenge("raw-token", profile),
      service.verifyAndConsumeChallenge("raw-token", profile),
    ])

    expect([first, second].sort()).toEqual(["linked", "used"])
    expect(identities).toHaveLength(1)
    expect(identities[0]).toMatchObject({ userId: "user-a", externalUserId: "123456789" })
  })

  it("rejects expired, used, invalid, and foreign Telegram identities", async () => {
    const now = new Date()
    const rows = new Map<string, { userId: string; usedAt: Date | null; expiresAt: Date }>([
      [hash("expired"), { userId: "user-a", usedAt: null, expiresAt: new Date(now.getTime() - 1000) }],
      [hash("used"), { userId: "user-a", usedAt: now, expiresAt: new Date(now.getTime() + 60_000) }],
    ])
    const prisma = {
      $transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback(tx),
    }
    const tx = {
      telegramLinkChallenge: {
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        findUnique: vi.fn(async ({ where }: { where: { tokenHash: string } }) => rows.get(where.tokenHash) ?? null),
      },
      channelIdentity: { findUnique: vi.fn(), create: vi.fn() },
      user: { findUnique: vi.fn() },
    }
    const service = new TelegramLinkService(prisma as never, 10)

    await expect(service.verifyAndConsumeChallenge("missing", profile)).resolves.toBe("invalid")
    await expect(service.verifyAndConsumeChallenge("expired", profile)).resolves.toBe("expired")
    await expect(service.verifyAndConsumeChallenge("used", profile)).resolves.toBe("used")
    await expect(service.replyForChallenge("missing", profile)).resolves.toBe("That linking code is invalid.")
    await expect(service.replyForChallenge("expired", profile)).resolves.toBe(
      "That linking code has expired. Please start again from Milo.",
    )
    await expect(service.replyForChallenge("used", profile)).resolves.toBe(
      "That linking code has already been used.",
    )
    expect(tx.channelIdentity.create).not.toHaveBeenCalled()
  })

  it("does not move a Telegram identity that belongs to another user", async () => {
    const prisma = {
      $transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback(tx),
    }
    const tx = {
      telegramLinkChallenge: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUnique: vi.fn().mockResolvedValue({ userId: "user-a" }),
      },
      channelIdentity: {
        findUnique: vi.fn().mockResolvedValue({ userId: "user-b", externalUserId: "123456789" }),
        create: vi.fn(),
      },
      user: { findUnique: vi.fn() },
    }
    const service = new TelegramLinkService(prisma as never, 10)

    await expect(service.verifyAndConsumeChallenge("raw-token", profile)).resolves.toBe("owned_by_another_user")
    expect(tx.channelIdentity.create).not.toHaveBeenCalled()
  })

  it("treats the same Telegram identity as already connected and does not create a duplicate", async () => {
    const prisma = {
      $transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback(tx),
    }
    const tx = {
      telegramLinkChallenge: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUnique: vi.fn().mockResolvedValue({ userId: "user-a" }),
      },
      channelIdentity: {
        findUnique: vi.fn().mockResolvedValue({ userId: "user-a", externalUserId: "123456789" }),
        create: vi.fn(),
      },
      user: { findUnique: vi.fn() },
    }
    const service = new TelegramLinkService(prisma as never, 10)

    await expect(service.replyForChallenge("raw-token", profile)).resolves.toBe(
      "Telegram is already connected to your Milo account.",
    )
    expect(tx.channelIdentity.create).not.toHaveBeenCalled()
  })

  it("does not attach a legacy Telegram user that belongs to someone else", async () => {
    const prisma = {
      $transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback(tx),
    }
    const tx = {
      telegramLinkChallenge: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUnique: vi.fn().mockResolvedValue({ userId: "user-a" }),
      },
      channelIdentity: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(),
      },
      user: { findUnique: vi.fn().mockResolvedValue({ id: "legacy-user" }) },
    }
    const service = new TelegramLinkService(prisma as never, 10)

    await expect(service.replyForChallenge("raw-token", profile)).resolves.toBe(
      "This Telegram account is already connected to another Milo account.",
    )
    expect(tx.channelIdentity.create).not.toHaveBeenCalled()
  })
})
