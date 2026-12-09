import type { PrismaClient } from "../../generated/prisma/client.js"
import type { Plan } from "./allowance.service.js"

export type PlanUser = { id: string; email: string | null; plan: Plan; createdAt: string }

/** Finding people by email and moving them between FREE and PRO, for admins. */
export class PlanService {
  constructor(private readonly db: Pick<PrismaClient, "user" | "authIdentity">) {}

  async find(query: string, limit = 20): Promise<PlanUser[]> {
    const text = query.trim()
    const identities = await this.db.authIdentity.findMany({
      where: text ? { email: { contains: text, mode: "insensitive" } } : { email: { not: null } },
      select: { userId: true, email: true },
      orderBy: { createdAt: "desc" },
      take: limit * 2,
    })
    const emailOf = new Map<string, string | null>()
    for (const identity of identities) if (!emailOf.has(identity.userId)) emailOf.set(identity.userId, identity.email)
    const users = await this.db.user.findMany({
      where: { id: { in: [...emailOf.keys()].slice(0, limit) } },
      select: { id: true, plan: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    })
    return users.map((user) => ({ id: user.id, email: emailOf.get(user.id) ?? null, plan: user.plan, createdAt: user.createdAt.toISOString() }))
  }

  /** Null when there's no such user. */
  async setPlan(userId: string, plan: Plan): Promise<Plan | null> {
    const found = await this.db.user.findUnique({ where: { id: userId }, select: { id: true } })
    if (!found) return null
    const user = await this.db.user.update({ where: { id: userId }, data: { plan }, select: { plan: true } })
    return user.plan
  }
}
