import { describe, expect, it, vi } from "vitest"

import { PendingActionService } from "../src/modules/pending-actions/pending-action.service.js"
import type { DisambiguationPayload } from "../src/modules/pending-actions/pending-action.types.js"

const userA = "ac76ac05-412e-423f-8c9e-362df136c86e"
const userB = "b7e1c2d3-4f5a-6789-abcd-ef0123456789"

function payload(ids: string[]): DisambiguationPayload {
  return {
    operation: "UPDATE_TRANSACTION",
    changes: { amount: "1220.00" },
    candidateIds: ids,
    candidateDates: ids.map(() => "2026-09-23T00:00:00.000Z"),
  }
}

function createService() {
  const rows = new Map<string, { id: string; userId: string; chatId: string; source: string; payload: DisambiguationPayload; createdAt: Date; expiresAt: Date }>()
  const repository = {
    upsert: vi.fn(async (input) => {
      const key = `${input.userId}:${input.chatId}`
      const saved = {
        id: "pending-1",
        userId: input.userId,
        chatId: input.chatId,
        source: input.source,
        payload: input.payload,
        createdAt: new Date(),
        expiresAt: input.expiresAt,
      }
      rows.set(key, saved)
      return saved
    }),
    findActive: vi.fn(async (userId: string, chatId: string) => rows.get(`${userId}:${chatId}`) ?? null),
    deleteActive: vi.fn(async (userId: string, chatId: string) => {
      rows.delete(`${userId}:${chatId}`)
    }),
  }

  return { service: new PendingActionService(repository as never), rows }
}

describe("pending action service", () => {
  it("stores candidate ids in order and replaces the previous action", async () => {
    const { service } = createService()

    await service.save({ userId: userA, chatId: "9", payload: payload(["a", "b"]) })
    await service.save({ userId: userA, chatId: "9", payload: payload(["c", "d", "e"]) })

    const active = await service.getActive(userA, "9")

    expect(active?.payload.candidateIds).toEqual(["c", "d", "e"])
    expect(active?.expiresAt.getTime()).toBeGreaterThan(Date.now())
  })

  it("ignores an expired action and another user's action", async () => {
    const { service, rows } = createService()

    await service.save({ userId: userA, chatId: "9", payload: payload(["a"]) })
    const row = rows.get(`${userA}:9`)
    if (row) {
      row.expiresAt = new Date(Date.now() - 1000)
    }

    expect(await service.getActive(userA, "9")).toBeNull()
    expect(rows.has(`${userA}:9`)).toBe(false)

    await service.save({ userId: userB, chatId: "9", payload: payload(["b"]) })
    expect(await service.getActive(userA, "9")).toBeNull()
    expect((await service.getActive(userB, "9"))?.payload.candidateIds).toEqual(["b"])
  })

  it("clears an action", async () => {
    const { service } = createService()

    await service.save({ userId: userA, chatId: "9", payload: payload(["a"]) })
    await service.clear(userA, "9")

    expect(await service.getActive(userA, "9")).toBeNull()
  })
})
