export type Plan = "FREE" | "PRO"

/** Today's allowance; a null limit means PRO (no limit). */
export type UsageStatus = {
  plan: Plan
  day: string
  ai: { used: number; limit: number | null }
  photo: { used: number; limit: number | null }
  isAdmin: boolean
}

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
  topUsers: { userId: string; email: string | null; plan: Plan; calls: number; costUsd: number }[]
  planning: {
    limits: { ai: number; photo: number }
    costPerAiUse: number | null
    costPerPhoto: number | null
    freeUserMaxPerMonth: number | null
    activeUserPerMonth: number | null
  }
}

export type PlanUser = { id: string; email: string | null; plan: Plan; createdAt: string }
