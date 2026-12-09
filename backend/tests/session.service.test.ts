import { describe, expect, it, vi } from "vitest"

import { hashSessionToken } from "../src/modules/auth/session-token.js"
import { SessionService } from "../src/modules/auth/session.service.js"

function prismaMock() {
  return {
    session: {
      create: vi.fn().mockResolvedValue({ id: "session-1" }),
      findUnique: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  }
}

describe("SessionService", () => {
  it("stores only the token hash and returns a raw token that can be looked up", async () => {
    const prisma = prismaMock()
    const service = new SessionService(prisma as never, 30)

    const created = await service.createSession("user-1")

    expect(created.token).not.toBe("")
    const stored = prisma.session.create.mock.calls[0]?.[0].data

    if (!stored) {
      throw new Error("session was not persisted")
    }
    expect(stored.userId).toBe("user-1")
    expect(stored.tokenHash).toBe(hashSessionToken(created.token))
    expect(stored.tokenHash).not.toBe(created.token)
    expect(JSON.stringify(stored)).not.toContain(created.token)

    prisma.session.findUnique.mockResolvedValue({
      id: "session-1",
      userId: "user-1",
      tokenHash: stored.tokenHash,
      expiresAt: stored.expiresAt,
      revokedAt: null,
    })

    const session = await service.getSessionByToken(created.token)
    expect(session?.userId).toBe("user-1")
    expect(prisma.session.findUnique).toHaveBeenCalledWith({
      where: { tokenHash: stored.tokenHash },
    })
  })

  it("resolves a safe user from an active session in one lookup", async () => {
    const prisma = prismaMock()
    const service = new SessionService(prisma as never, 30)
    prisma.session.findUnique.mockResolvedValue({
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: {
        id: "user-1",
        firstName: "Asha",
        lastName: "Rao",
        authIdentities: [{ email: "user@example.com" }],
      },
    })

    const user = await service.resolveAuthenticatedUser("raw-token")

    expect(user).toEqual({ id: "user-1", email: "user@example.com", name: "Asha Rao" })
    expect(JSON.stringify(user)).not.toContain("tokenHash")
    expect(prisma.session.findUnique).toHaveBeenCalledWith({
      where: { tokenHash: hashSessionToken("raw-token") },
      select: expect.any(Object),
    })
  })

  it("rejects an unknown, expired, or revoked token", async () => {
    const prisma = prismaMock()
    const service = new SessionService(prisma as never, 30)
    const future = new Date(Date.now() + 60_000)
    const past = new Date(Date.now() - 60_000)

    prisma.session.findUnique.mockResolvedValueOnce(null)
    await expect(service.getSessionByToken("missing")).resolves.toBeNull()

    prisma.session.findUnique.mockResolvedValueOnce({
      userId: "user-1",
      expiresAt: past,
      revokedAt: null,
    })
    await expect(service.getSessionByToken("expired")).resolves.toBeNull()

    prisma.session.findUnique.mockResolvedValueOnce({
      userId: "user-1",
      expiresAt: future,
      revokedAt: new Date(),
    })
    await expect(service.getSessionByToken("revoked")).resolves.toBeNull()
  })

  it("revokes one session and all sessions for a user", async () => {
    const prisma = prismaMock()
    const service = new SessionService(prisma as never, 30)

    await service.revokeSession("raw-token")
    await service.revokeAllUserSessions("user-1")

    expect(prisma.session.updateMany).toHaveBeenNthCalledWith(1, {
      where: {
        tokenHash: hashSessionToken("raw-token"),
        revokedAt: null,
      },
      data: { revokedAt: expect.any(Date) },
    })
    expect(prisma.session.updateMany).toHaveBeenNthCalledWith(2, {
      where: {
        userId: "user-1",
        revokedAt: null,
      },
      data: { revokedAt: expect.any(Date) },
    })
  })
})
