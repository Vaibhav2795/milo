import { useEffect, useState, type FC } from "react"
import { Link } from "react-router-dom"
import { getUsage } from "../../api/usage"
import { ApiError } from "../../lib/apiClient"
import { pagePath } from "../../lib/routes"
import type { UsageStatus } from "../../types/usage"

/**
 * The plan and what's left of today's allowance. Says plainly what counts:
 * quick entries, /commands and bank SMS never do.
 */
export const YourPlan: FC = () => {
  const [usage, setUsage] = useState<UsageStatus | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    getUsage(controller.signal)
      .then(setUsage)
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return
        setError(caught instanceof ApiError ? caught.message : "Couldn’t load your plan.")
      })
    return () => controller.abort()
  }, [])

  return (
    <section
      className="settings-card"
      aria-labelledby="your-plan-title"
    >
      <div className="flex items-baseline justify-between gap-3 mb-1">
        <h2
          id="your-plan-title"
          className="font-bold text-foreground"
          style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title-sm)", letterSpacing: "var(--tracking-display)" }}
        >
          Your plan
        </h2>
        {usage && <span className="plan-badge rounded-full px-2.5 py-0.5 text-xs font-semibold">{usage.plan === "PRO" ? "Pro" : "Free"}</span>}
      </div>

      {!usage && !error && <p className="text-sm text-subtle">Loading…</p>}
      {error && <p className="text-sm text-danger">{error}</p>}

      {usage && usage.plan === "PRO" && <p className="text-sm text-muted">No daily limits. Use the AI, photos and voice as much as you like.</p>}

      {usage && usage.plan === "FREE" && (
        <>
          <p className="text-sm text-muted mb-4">
            Quick entries like “450 Swiggy”, /commands and bank SMS are always free. These count, and reset at midnight:
          </p>
          <div className="flex flex-col gap-3">
            <Meter label="AI messages and voice notes" used={usage.ai.used} limit={usage.ai.limit ?? 0} />
            <Meter label="Photos of receipts" used={usage.photo.used} limit={usage.photo.limit ?? 0} />
          </div>
        </>
      )}

      {usage?.isAdmin && (
        <Link to={pagePath.admin} className="btn-ghost mt-5 inline-flex rounded-xl px-4 py-2 text-sm font-semibold" style={{ border: "1px solid var(--color-border)" }}>
          AI spend and plans
        </Link>
      )}
    </section>
  )
}

const Meter: FC<{ label: string; used: number; limit: number }> = ({ label, used, limit }) => {
  const left = Math.max(0, limit - used)
  const share = limit > 0 ? Math.min(1, used / limit) : 1
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-foreground font-medium">{label}</span>
        <span className="text-muted tabular-nums shrink-0">{left === 0 ? "None left today" : `${left} of ${limit} left`}</span>
      </div>
      <div
        className="plan-meter mt-1.5 h-1.5 rounded-full overflow-hidden"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
        aria-valuetext={`${used} of ${limit} used`}
      >
        <div className={`plan-meter-fill h-full rounded-full ${left === 0 ? "spent" : ""}`} style={{ width: `${share * 100}%` }} />
      </div>
    </div>
  )
}
