import { readFileSync } from "node:fs"
import { describe, expect, it, vi } from "vitest"

import { ChatMessageRepository } from "../src/modules/telegram/chat-message.repository.js"
import {
  AuthProvider,
  Channel,
  IdentityChannel,
} from "../src/modules/identity/identity.types.js"

const migration = readFileSync(
  new URL(
    "../prisma/migrations/20260925152928_add_identity_channels_conversations/migration.sql",
    import.meta.url,
  ),
  "utf8",
)

const schema = readFileSync(new URL("../prisma/schema.prisma", import.meta.url), "utf8")

describe("identity foundation schema", () => {
  it("keeps authentication providers separate from communication channels", () => {
    expect(AuthProvider).toEqual({ EMAIL: "EMAIL", GOOGLE: "GOOGLE" })
    expect(Channel).toEqual({
      WEB: "WEB",
      TELEGRAM: "TELEGRAM",
      WHATSAPP: "WHATSAPP",
    })
    expect(IdentityChannel).toEqual({
      TELEGRAM: "TELEGRAM",
      WHATSAPP: "WHATSAPP",
    })
    expect(schema).not.toMatch(/enum AuthProvider \{[^}]*TELEGRAM/s)
    expect(schema).not.toMatch(/enum AuthProvider \{[^}]*WHATSAPP/s)
    expect(schema).not.toMatch(/enum IdentityChannel \{[^}]*WEB/s)
    expect(schema).not.toMatch(/password\s+String/)
    expect(schema).toContain("passwordHash")
  })

  it("lets one user hold EMAIL and GOOGLE without duplicating a provider account", () => {
    expect(migration).toContain(
      'CREATE UNIQUE INDEX "auth_identities_provider_providerAccountId_key" ON "auth_identities"("provider", "providerAccountId")',
    )
    expect(migration).toContain('CREATE INDEX "auth_identities_userId_idx" ON "auth_identities"("userId")')
    expect(migration).not.toContain('CREATE UNIQUE INDEX "auth_identities_userId_key"')
    expect(migration).not.toContain('CREATE UNIQUE INDEX "auth_identities_userId_provider_key"')
  })

  it("allows one Telegram and one WhatsApp identity per user, and blocks shared external ids", () => {
    expect(migration).toContain(
      'CREATE UNIQUE INDEX "channel_identities_userId_channel_key" ON "channel_identities"("userId", "channel")',
    )
    expect(migration).toContain(
      'CREATE UNIQUE INDEX "channel_identities_channel_externalUserId_key" ON "channel_identities"("channel", "externalUserId")',
    )
    expect(migration).toContain(`CREATE TYPE "IdentityChannel" AS ENUM ('TELEGRAM', 'WHATSAPP')`)
  })

  it("scopes conversations to a user and keeps an external conversation on one channel mapping", () => {
    expect(migration).toContain(`CREATE TYPE "Channel" AS ENUM ('WEB', 'TELEGRAM', 'WHATSAPP')`)
    expect(migration).toContain('CREATE INDEX "conversations_userId_idx" ON "conversations"("userId")')
    expect(migration).toContain(
      'CREATE INDEX "conversations_userId_channel_idx" ON "conversations"("userId", "channel")',
    )
    expect(migration).toContain(
      'CREATE UNIQUE INDEX "conversations_channel_externalConversationId_key" ON "conversations"("channel", "externalConversationId")',
    )
    expect(migration).toContain('"externalConversationId" TEXT,')
  })

  it("adds a nullable conversation link without requiring existing chat messages to change", () => {
    expect(migration).toContain('ALTER TABLE "chat_messages" ADD COLUMN     "conversationId" UUID')
    expect(migration).not.toMatch(/"conversationId" UUID NOT NULL/)
    expect(migration).toContain(
      'ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE SET NULL',
    )
    expect(migration).not.toContain("telegram_updates")
    expect(migration).not.toContain("DROP TABLE")
    expect(migration).not.toContain("DELETE FROM")
  })
})

describe("ChatMessage conversation link", () => {
  it("still stores Telegram messages without a conversation id", async () => {
    const create = vi.fn().mockResolvedValue({ id: "msg-1" })
    const repository = new ChatMessageRepository({ chatMessage: { create } } as never)

    await repository.createUserMessage({
      userId: "user-1",
      externalMessageId: "42",
      content: "I saved ₹50k for my car",
    })

    expect(create).toHaveBeenCalledWith({
      data: {
        userId: "user-1",
        role: "USER",
        content: "I saved ₹50k for my car",
        source: "TELEGRAM",
        externalMessageId: "42",
      },
    })
  })
})
