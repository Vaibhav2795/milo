import type { PrismaClient } from "../../generated/prisma/client.js"
import type { Limits } from "./allowance.service.js"

/**
 * What the AI has cost, for the admin page: totals, by day, by feature, by
 * model and by user, plus the numbers needed to price a plan.
 */
export type Feature = "CHAT" | "PHOTO" | "VOICE" | "TELEGRAM"

export type UsageReport = {
  days: number
  from: string
  to: string
  usdToInr: number
  totals: { calls: number; costUsd: number; inputTokens: number; outputTokens: number; users: number; unpricedCalls: number }
  byDay: { day: string; calls: number; costUsd: number }[]
  byFeature: { feature: Feature; calls: number; costUsd: number }[]
  byModel: { provider: string; model: string; calls: number; inputTokens: number; outputTokens: number; costUsd: number; priced: boolean }[]
  topUsers: { userId: string; email: string | null; plan: "FREE" | "PRO"; calls: number; costUsd: number }[]
  planning: Planning
}

export type Planning = {
  limits: Limits
  /** Average cost of one AI message (chat, Telegram or voice), in dollars. Null before any. */
  costPerAiUse: number | null
  costPerPhoto: number | null
  /** A free user who uses the whole allowance every day for 30 days. */
  freeUserMaxPerMonth: number | null
  /** What an active user actually cost over the period, scaled to 30 days. */
  activeUserPerMonth: number | null
}

const AI_USES: Feature[] = ["CHAT", "TELEGRAM", "VOICE"]

/** The planning numbers, from per-feature totals. Separate so it can be tested without a database. */
export function planFrom(input: {
  byFeature: UsageReport["byFeature"]
  limits: Limits
  totalCostUsd: number
  activeUsers: number
  days: number
}): Planning {
  const sum = (features: Feature[]) => {
    const rows = input.byFeature.filter((row) => features.includes(row.feature))
    const calls = rows.reduce((total, row) => total + row.calls, 0)
    const cost = rows.reduce((total, row) => total + row.costUsd, 0)
    return calls > 0 ? cost / calls : null
  }
  const costPerAiUse = sum(AI_USES)
  const costPerPhoto = sum(["PHOTO"])
  const freeUserMaxPerMonth =
    costPerAiUse === null && costPerPhoto === null
      ? null
      : 30 * (input.limits.ai * (costPerAiUse ?? 0) + input.limits.photo * (costPerPhoto ?? 0))
  const activeUserPerMonth = input.activeUsers > 0 ? (input.totalCostUsd / input.activeUsers) * (30 / input.days) : null
  return { limits: input.limits, costPerAiUse, costPerPhoto, freeUserMaxPerMonth, activeUserPerMonth }
}

/** Every day of the period, oldest first, with zeros where nothing happened. */
export function fillDays(rows: { day: string; calls: number; costUsd: number }[], from: Date, days: number, timeZone: string) {
  const byDay = new Map(rows.map((row) => [row.day, row]))
  const format = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
  const out: { day: string; calls: number; costUsd: number }[] = []
  for (let i = 0; i < days; i++) {
    const day = format.format(new Date(from.getTime() + i * 86_400_000))
    if (out.at(-1)?.day === day) continue
    out.push(byDay.get(day) ?? { day, calls: 0, costUsd: 0 })
  }
  return out
}

type Db = Pick<PrismaClient, "aiUsage" | "user" | "authIdentity" | "$queryRaw">

const REPORT_ZONE = "Asia/Kolkata"

export class UsageReportService {
  constructor(
    private readonly db: Db,
    private readonly settings: () => { limits: Limits; usdToInr: number },
    private readonly now: () => Date = () => new Date(),
  ) {}

  async report(days: number): Promise<UsageReport> {
    const to = this.now()
    const from = new Date(to.getTime() - (days - 1) * 86_400_000)
    from.setUTCHours(0, 0, 0, 0)
    const where = { createdAt: { gte: from } }

    const [totals, unpriced, users, features, models, perUser, daily] = await Promise.all([
      this.db.aiUsage.aggregate({ where, _count: { _all: true }, _sum: { costUsd: true, inputTokens: true, outputTokens: true } }),
      this.db.aiUsage.count({ where: { ...where, costUsd: null } }),
      this.db.aiUsage.groupBy({ by: ["userId"], where: { ...where, userId: { not: null } } }),
      this.db.aiUsage.groupBy({ by: ["feature"], where, _count: { _all: true }, _sum: { costUsd: true } }),
      this.db.aiUsage.groupBy({
        by: ["provider", "model"],
        where,
        _count: { _all: true, costUsd: true },
        _sum: { costUsd: true, inputTokens: true, outputTokens: true },
      }),
      this.db.aiUsage.groupBy({
        by: ["userId"],
        where: { ...where, userId: { not: null } },
        _count: { _all: true },
        _sum: { costUsd: true },
        orderBy: { _sum: { costUsd: "desc" } },
        take: 20,
      }),
      this.db.$queryRaw<{ day: string; calls: bigint; cost: string | null }[]>`
        SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${REPORT_ZONE}, 'YYYY-MM-DD') AS day,
               count(*) AS calls,
               sum("costUsd")::text AS cost
        FROM "ai_usage"
        WHERE "createdAt" >= ${from}
        GROUP BY 1
        ORDER BY 1`,
    ])

    const userIds = perUser.map((row) => row.userId!).filter(Boolean)
    const [plans, emails] = await Promise.all([
      this.db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, plan: true } }),
      this.db.authIdentity.findMany({ where: { userId: { in: userIds }, email: { not: null } }, select: { userId: true, email: true } }),
    ])
    const planOf = new Map(plans.map((user) => [user.id, user.plan]))
    const emailOf = new Map(emails.map((identity) => [identity.userId, identity.email]))

    const { limits, usdToInr } = this.settings()
    const byFeature = features.map((row) => ({ feature: row.feature as Feature, calls: row._count._all, costUsd: Number(row._sum.costUsd ?? 0) }))
    const totalCostUsd = Number(totals._sum.costUsd ?? 0)

    return {
      days,
      from: from.toISOString(),
      to: to.toISOString(),
      usdToInr,
      totals: {
        calls: totals._count._all,
        costUsd: totalCostUsd,
        inputTokens: totals._sum.inputTokens ?? 0,
        outputTokens: totals._sum.outputTokens ?? 0,
        users: users.length,
        unpricedCalls: unpriced,
      },
      byDay: fillDays(
        daily.map((row) => ({ day: row.day, calls: Number(row.calls), costUsd: Number(row.cost ?? 0) })),
        from,
        days,
        REPORT_ZONE,
      ),
      byFeature: byFeature.sort((a, b) => b.costUsd - a.costUsd),
      byModel: models
        .map((row) => ({
          provider: row.provider,
          model: row.model,
          calls: row._count._all,
          inputTokens: row._sum.inputTokens ?? 0,
          outputTokens: row._sum.outputTokens ?? 0,
          costUsd: Number(row._sum.costUsd ?? 0),
          // A model is priced when its calls have a cost (_count of a column skips nulls).
          priced: row._count.costUsd === row._count._all,
        }))
        .sort((a, b) => b.costUsd - a.costUsd || b.calls - a.calls),
      topUsers: perUser.map((row) => ({
        userId: row.userId!,
        email: emailOf.get(row.userId!) ?? null,
        plan: planOf.get(row.userId!) ?? "FREE",
        calls: row._count._all,
        costUsd: Number(row._sum.costUsd ?? 0),
      })),
      planning: planFrom({ byFeature, limits, totalCostUsd, activeUsers: users.length, days }),
    }
  }
}
