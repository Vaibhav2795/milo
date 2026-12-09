import { useEffect, useState, type FC } from "react"
import { getDashboardOverview } from "../api/dashboard"
import { askMilo } from "../lib/askMilo"
import { subscribeFinancialRefresh } from "../lib/refreshData"
import type { DashboardOverview } from "../types/dashboard"

type Glance = { spent: number; over: string[]; close: string[] }

function toGlance(overview: DashboardOverview): Glance {
  return {
    spent: Math.round(Number(overview.month.expenses) || 0),
    over: overview.budgets.filter((budget) => budget.percentage >= 100).map((budget) => budget.category),
    close: overview.budgets.filter((budget) => budget.percentage >= 80 && budget.percentage < 100).map((budget) => budget.category),
  }
}

/** Stays current: refetches whenever something saves, undoes or deletes. */
function useGlance(): Glance | null {
  const [glance, setGlance] = useState<Glance | null>(null)

  useEffect(() => {
    let controller = new AbortController()
    const load = () => {
      controller.abort()
      controller = new AbortController()
      getDashboardOverview(controller.signal)
        .then((overview) => setGlance(toGlance(overview)))
        .catch(() => {
          // A glance is a nicety: on failure keep what was there.
        })
    }
    load()
    const unsubscribe = subscribeFinancialRefresh(load)
    return () => {
      unsubscribe()
      controller.abort()
    }
  }, [])

  return glance
}

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })

/** This month's spending in the top bar; amber near a budget, red over one. Tap for the summary. */
export const MonthGlance: FC = () => {
  const glance = useGlance()
  if (!glance || (glance.spent === 0 && glance.over.length === 0)) return null

  const now = new Date()
  const month = now.toLocaleDateString("en-IN", { month: "short" })
  const monthLong = now.toLocaleDateString("en-IN", { month: "long" })
  const tone = glance.over.length > 0 ? "danger" : glance.close.length > 0 ? "warning" : null
  const note =
    glance.over.length > 0 ? describe(glance.over, "over budget", "over") : glance.close.length > 0 ? describe(glance.close, "close to budget", "close to the limit") : null

  return (
    <button
      type="button"
      onClick={() => askMilo("How's my month going?")}
      className="month-glance flex items-center gap-1.5 rounded-full px-3 py-1.5"
      title={note ?? undefined}
      aria-label={`${rupees.format(glance.spent)} spent in ${monthLong}${note ? `, ${note}` : ""}. Show this month.`}
    >
      {tone && <span aria-hidden="true" className="shrink-0 rounded-full" style={{ width: 7, height: 7, background: `var(--color-${tone})` }} />}
      <span className="font-semibold tabular-nums text-foreground">{rupees.format(glance.spent)}</span>
      <span className="text-muted">in {month}</span>
    </button>
  )
}

/** "Food over budget", or "2 budgets over". */
function describe(names: string[], one: string, many: string): string {
  return names.length === 1 ? `${names[0]} ${one}` : `${names.length} budgets ${many}`
}
