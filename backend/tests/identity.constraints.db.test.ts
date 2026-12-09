import { readFileSync } from "node:fs"
import { PrismaPg } from "@prisma/adapter-pg"
import dotenv from "dotenv"
import { afterAll, describe, expect, it } from "vitest"

import { PrismaClient } from "../src/generated/prisma/client.js"

const envFile = dotenv.parse(readFileSync(new URL("../.env", import.meta.url), "utf8"))
const databaseUrl = envFile.DATABASE_URL

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to verify identity constraints")
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
})

class Rollback extends Error {
  constructor() {
    super("rollback")
    this.name = "Rollback"
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  )
}

async function withUser(run: (userId: string, tx: PrismaClient) => Promise<void>) {
  try {
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({ data: {} })
      await run(user.id, tx as unknown as PrismaClient)
      throw new Rollback()
    })
  } catch (error) {
    if (!(error instanceof Rollback)) {
      throw error
    }
  }
}

describe("identity database constraints", () => {
  afterAll(async () => {
    await prisma.$disconnect()
  })

  it("stores an EMAIL identity and a GOOGLE identity on the same user", async () => {
    await withUser(async (userId, tx) => {
      await tx.authIdentity.create({
        data: {
          userId,
          provider: "EMAIL",
          providerAccountId: "user@example.com",
          email: "user@example.com",
          passwordHash: "hash-only",
        },
      })
      await tx.authIdentity.create({
        data: {
          userId,
          provider: "GOOGLE",
          providerAccountId: "google-subject-123",
          email: "user@example.com",
        },
      })

      const identities = await tx.authIdentity.findMany({ where: { userId } })
      expect(identities.map((identity) => identity.provider).sort()).toEqual([
        "EMAIL",
        "GOOGLE",
      ])
      expect(identities.every((identity) => !("password" in identity && identity.password))).toBe(
        true,
      )
    })
  })

  it("rejects a duplicate provider account id for the same provider", async () => {
    const first = await prisma.user.create({ data: {} })
    const second = await prisma.user.create({ data: {} })

    try {
      await prisma.authIdentity.create({
        data: {
          userId: first.id,
          provider: "EMAIL",
          providerAccountId: "shared@example.com",
        },
      })

      await expect(
        prisma.authIdentity.create({
          data: {
            userId: second.id,
            provider: "EMAIL",
            providerAccountId: "shared@example.com",
          },
        }),
      ).rejects.toSatisfy(isUniqueViolation)
    } finally {
      await prisma.user.deleteMany({ where: { id: { in: [first.id, second.id] } } })
    }
  })

  it("lets one user hold Telegram and WhatsApp, and blocks a shared external id", async () => {
    await withUser(async (userId, tx) => {
      await tx.channelIdentity.create({
        data: {
          userId,
          channel: "TELEGRAM",
          externalUserId: "123456789",
          username: "milo",
        },
      })
      await tx.channelIdentity.create({
        data: {
          userId,
          channel: "WHATSAPP",
          externalUserId: "+91XXXXXXXXXX",
        },
      })

      const channels = await tx.channelIdentity.findMany({ where: { userId } })
      expect(channels.map((channel) => channel.channel).sort()).toEqual(["TELEGRAM", "WHATSAPP"])

      await expect(
        tx.channelIdentity.create({
          data: {
            userId,
            channel: "TELEGRAM",
            externalUserId: "999",
          },
        }),
      ).rejects.toSatisfy(isUniqueViolation)
    })

    const owner = await prisma.user.create({ data: {} })
    const other = await prisma.user.create({ data: {} })

    try {
      await prisma.channelIdentity.create({
        data: {
          userId: owner.id,
          channel: "WHATSAPP",
          externalUserId: "+919800000000",
        },
      })

      await expect(
        prisma.channelIdentity.create({
          data: {
            userId: other.id,
            channel: "WHATSAPP",
            externalUserId: "+919800000000",
          },
        }),
      ).rejects.toSatisfy(isUniqueViolation)
    } finally {
      await prisma.user.deleteMany({ where: { id: { in: [owner.id, other.id] } } })
    }
  })

  it("keeps web, telegram, and whatsapp conversations on one user", async () => {
    const user = await prisma.user.create({ data: {} })
    const other = await prisma.user.create({ data: {} })

    try {
      const web = await prisma.conversation.create({
        data: { userId: user.id, channel: "WEB", title: "Web chat" },
      })
      const telegram = await prisma.conversation.create({
        data: {
          userId: user.id,
          channel: "TELEGRAM",
          externalConversationId: "tg-chat-1",
        },
      })
      const whatsapp = await prisma.conversation.create({
        data: {
          userId: user.id,
          channel: "WHATSAPP",
          externalConversationId: "wa-chat-1",
        },
      })

      const conversations = await prisma.conversation.findMany({ where: { userId: user.id } })
      expect(conversations.map((conversation) => conversation.channel).sort()).toEqual([
        "TELEGRAM",
        "WEB",
        "WHATSAPP",
      ])

      const message = await prisma.chatMessage.create({
        data: {
          userId: user.id,
          conversationId: web.id,
          source: "WEB",
          role: "USER",
          content: "How much have I saved for my car?",
        },
      })
      expect(message.conversationId).toBe(web.id)

      const legacy = await prisma.chatMessage.create({
        data: {
          userId: user.id,
          source: "TELEGRAM",
          role: "USER",
          content: "I saved ₹50k for my car",
          externalMessageId: `legacy-${user.id}`,
        },
      })
      expect(legacy.conversationId).toBeNull()

      await expect(
        prisma.conversation.create({
          data: {
            userId: other.id,
            channel: "TELEGRAM",
            externalConversationId: "tg-chat-1",
          },
        }),
      ).rejects.toSatisfy(isUniqueViolation)

      expect(telegram.userId).toBe(user.id)
      expect(whatsapp.userId).toBe(user.id)
    } finally {
      await prisma.user.deleteMany({ where: { id: { in: [user.id, other.id] } } })
    }
  })
})
