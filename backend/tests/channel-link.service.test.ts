import { describe, expect, it } from "vitest"
import { Prisma } from "../src/generated/prisma/client.js"

import type { ChannelIdentityRepository } from "../src/modules/identity/channel-identity.repository.js"
import {
  ChannelOwnedByAnotherUserError,
  UserChannelAlreadyLinkedError,
} from "../src/modules/identity/channel-link.errors.js"
import { ChannelLinkService } from "../src/modules/identity/channel-link.service.js"

type Row = {
  id: string
  userId: string
  channel: "TELEGRAM" | "WHATSAPP"
  externalUserId: string
  username: string | null
  displayName: string | null
  metadata: unknown
}

function memoryRepository() {
  const rows: Row[] = []

  const repository = {
    async findByUser(userId: string) {
      return rows.filter((row) => row.userId === userId)
    },
    async findByUserAndChannel(userId: string, channel: Row["channel"]) {
      return rows.find((row) => row.userId === userId && row.channel === channel) ?? null
    },
    async findByChannelAndExternalUserId(channel: Row["channel"], externalUserId: string) {
      return rows.find((row) => row.channel === channel && row.externalUserId === externalUserId) ?? null
    },
    async create(input: Omit<Row, "id">) {
      const row = { ...input, id: `id-${rows.length + 1}` }
      rows.push(row)
      return row
    },
    async deleteByUserAndChannel(userId: string, channel: Row["channel"]) {
      const before = rows.length
      for (let index = rows.length - 1; index >= 0; index -= 1) {
        const row = rows[index]
        if (row && row.userId === userId && row.channel === channel) rows.splice(index, 1)
      }
      return { count: before - rows.length }
    },
  }

  return repository as ChannelIdentityRepository
}

describe("ChannelLinkService", () => {
  it("links Telegram and WhatsApp without creating another user", async () => {
    const service = new ChannelLinkService(memoryRepository())

    await expect(service.linkTelegram("user-1", {
      externalUserId: "123",
      username: "vaibhav",
      firstName: "Vaibhav",
      lastName: "Sinha",
    })).resolves.toEqual({ created: true })

    await expect(service.getLinkedChannels("user-1")).resolves.toEqual({
      telegram: { connected: true, username: "vaibhav" },
      whatsapp: { connected: false },
    })

    await service.linkWhatsApp("user-1", { externalUserId: "9198" })
    await expect(service.getLinkedChannels("user-1")).resolves.toEqual({
      telegram: { connected: true, username: "vaibhav" },
      whatsapp: { connected: true },
    })
  })

  it("returns the existing link when the same user repeats it", async () => {
    const service = new ChannelLinkService(memoryRepository())
    await service.linkTelegram("user-1", { externalUserId: "123" })

    await expect(service.linkTelegram("user-1", { externalUserId: "123" })).resolves.toEqual({ created: false })
  })

  it("rejects a second channel for the same user and an identity owned by someone else", async () => {
    const service = new ChannelLinkService(memoryRepository())
    await service.linkTelegram("user-1", { externalUserId: "123" })
    await service.linkWhatsApp("user-2", { externalUserId: "555" })

    await expect(service.linkTelegram("user-1", { externalUserId: "999" })).rejects.toBeInstanceOf(UserChannelAlreadyLinkedError)
    await expect(service.linkTelegram("user-2", { externalUserId: "123" })).rejects.toBeInstanceOf(ChannelOwnedByAnotherUserError)
    await expect(service.linkWhatsApp("user-1", { externalUserId: "555" })).rejects.toBeInstanceOf(ChannelOwnedByAnotherUserError)
    await expect(service.linkWhatsApp("user-2", { externalUserId: "777" })).rejects.toBeInstanceOf(UserChannelAlreadyLinkedError)
  })

  it("unlinks only the authenticated user's channel", async () => {
    const service = new ChannelLinkService(memoryRepository())
    await service.linkTelegram("user-1", { externalUserId: "123" })
    await service.linkTelegram("user-2", { externalUserId: "456" })

    await service.unlinkTelegram("user-1")
    await service.unlinkTelegram("user-1")

    await expect(service.getLinkedChannels("user-1")).resolves.toEqual({
      telegram: { connected: false },
      whatsapp: { connected: false },
    })
    await expect(service.getLinkedChannels("user-2")).resolves.toMatchObject({
      telegram: { connected: true },
    })
  })

  it("maps a unique-constraint race to a conflict instead of a Prisma error", async () => {
    const winner = {
      id: "existing",
      userId: "user-2",
      channel: "TELEGRAM" as const,
      externalUserId: "123",
      username: null,
      displayName: null,
    }
    let lookups = 0
    const repository = {
      findByChannelAndExternalUserId: async () => {
        lookups += 1
        return lookups === 1 ? null : winner
      },
      findByUserAndChannel: async () => null,
      findByUser: async () => [],
      create: async () => {
        throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
          code: "P2002",
          clientVersion: "test",
        })
      },
      deleteByUserAndChannel: async () => ({ count: 0 }),
    }

    const service = new ChannelLinkService(repository as unknown as ChannelIdentityRepository)
    await expect(service.linkTelegram("user-1", { externalUserId: "123" })).rejects.toBeInstanceOf(ChannelOwnedByAnotherUserError)
  })
})
