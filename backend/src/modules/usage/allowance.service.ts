import type { PrismaClient } from "../../generated/prisma/client.js"

/**
 * The free plan's daily allowance: so many AI uses (messages Milo needs the AI
 * to read, and voice notes) and photos a day, counted in the user's own day.
 * Messages that need no AI ("450 Swiggy", /commands, bank SMS) never count.
 * PRO has no limit, but its uses are still counted for the admin page.
 */
export type AllowanceKind = "ai" | "photo"
export type Limits = Record<AllowanceKind, number>
export type Plan = "FREE" | "PRO"

export type AllowanceStatus = {
  plan: Plan
  /** The user's local date the counts are for, YYYY-MM-DD. */
  day: string
  ai: { used: number; limit: number | null }
  photo: { used: number; limit: number | null }
}

export type Take = { ok: true } | { ok: false; limit: number }

/** What the chat needs: take one use before calling the AI; give it back if the call failed. */
export interface Allowance {
  take(userId: string, kind: AllowanceKind): Promise<Take>
  giveBack(userId: string, kind: AllowanceKind): Promise<void>
}

const FIELD = { ai: "aiUses", photo: "photos" } as const

/** "2026-12-08" in the given time zone. */
export function localDay(at: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at)
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(at)
  }
}

type Db = Pick<PrismaClient, "usageDay" | "user">

export class AllowanceService implements Allowance {
  constructor(
    private readonly db: Db,
    private readonly limits: () => Limits,
    private readonly timeZoneOf: (userId: string) => Promise<string>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async take(userId: string, kind: AllowanceKind): Promise<Take> {
    const [plan, day] = await Promise.all([this.plan(userId), this.today(userId)])
    const limit = plan === "PRO" ? null : this.limits()[kind]
    await this.db.usageDay.upsert({ where: { userId_day: { userId, day } }, create: { userId, day }, update: {} })
    const field = FIELD[kind]
    // One statement checks and counts, so two messages at once can't both slip past the limit.
    const counted = await this.db.usageDay.updateMany({
      where: { userId, day, ...(limit === null ? {} : { [field]: { lt: limit } }) },
      data: { [field]: { increment: 1 } },
    })
    return counted.count === 1 || limit === null ? { ok: true } : { ok: false, limit }
  }

  async giveBack(userId: string, kind: AllowanceKind): Promise<void> {
    const day = await this.today(userId)
    const field = FIELD[kind]
    await this.db.usageDay.updateMany({ where: { userId, day, [field]: { gt: 0 } }, data: { [field]: { decrement: 1 } } })
  }

  async status(userId: string): Promise<AllowanceStatus> {
    const [plan, day] = await Promise.all([this.plan(userId), this.today(userId)])
    const row = await this.db.usageDay.findUnique({ where: { userId_day: { userId, day } } })
    const limits = this.limits()
    return {
      plan,
      day,
      ai: { used: row?.aiUses ?? 0, limit: plan === "PRO" ? null : limits.ai },
      photo: { used: row?.photos ?? 0, limit: plan === "PRO" ? null : limits.photo },
    }
  }

  private async plan(userId: string): Promise<Plan> {
    const user = await this.db.user.findUnique({ where: { id: userId }, select: { plan: true } })
    return user?.plan ?? "FREE"
  }

  private async today(userId: string): Promise<string> {
    return localDay(this.now(), await this.timeZoneOf(userId))
  }
}
