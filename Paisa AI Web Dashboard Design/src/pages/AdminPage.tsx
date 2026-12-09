import { useEffect, useId, useState, type FC, type FormEvent, type ReactNode } from "react"
import { findUsers, getAiUsageReport, setUserPlan } from "../api/usage"
import { ApiError } from "../lib/apiClient"
import { compactCount, inr, usd } from "../lib/spend"
import type { Feature, Plan, PlanUser, UsageReport } from "../types/usage"

const RANGES = [7, 30, 90] as const

const FEATURE_NAME: Record<Feature, string> = {
  CHAT: "Web chat",
  TELEGRAM: "Telegram",
  PHOTO: "Photos",
  VOICE: "Voice notes",
}

const cardStyle = { background: "var(--color-surface)", border: "1px solid var(--color-border)", boxShadow: "var(--shadow-card)" }

/**
 * What the AI costs and who it costs it for, to plan prices: spend by day,
 * by feature and by model, the cost of one message and one photo, what a free
 * user at the limit would cost a month, and the people costing the most (whose
 * plan can be changed here).
 */
const AdminPage: FC = () => {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30)
  const [report, setReport] = useState<UsageReport | null>(null)
  const [state, setState] = useState<"loading" | "ready" | "forbidden" | "error">("loading")
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setState("loading")
    getAiUsageReport(days, controller.signal)
      .then((next) => {
        setReport(next)
        setState("ready")
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return
        if (caught instanceof ApiError && caught.status === 404) return setState("forbidden")
        setError(caught instanceof ApiError ? caught.message : "Couldn’t load the report.")
        setState("error")
      })
    return () => controller.abort()
  }, [days])

  if (state === "forbidden") {
    return <p className="p-6 text-sm text-muted">This page is for admins.</p>
  }

  const rate = report?.usdToInr ?? 88
  const money = (value: number) => inr(value, rate)

  return (
    <div className="flex flex-col gap-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Every AI call, priced when it was made. Rupees at ₹{rate} to the dollar.</p>
        <div role="radiogroup" aria-label="Period" className="range-chips flex gap-1 rounded-xl p-1">
          {RANGES.map((range) => (
            <button
              key={range}
              type="button"
              role="radio"
              aria-checked={days === range}
              onClick={() => setDays(range)}
              className="range-chip rounded-lg px-3 py-1 text-sm font-semibold"
            >
              {range} days
            </button>
          ))}
        </div>
      </div>

      {state === "error" && <p className="text-sm text-danger">{error}</p>}
      {state === "loading" && !report && <p className="text-sm text-subtle">Loading…</p>}

      {report && (
        <div className={`flex flex-col gap-5 ${state === "loading" ? "opacity-60" : ""}`} aria-busy={state === "loading"}>
          <div className="stat-row grid gap-3">
            <Stat label={`Spent in ${report.days} days`} value={money(report.totals.costUsd)} note={usd(report.totals.costUsd)} hero />
            <Stat label="AI calls" value={compactCount(report.totals.calls)} note={`${compactCount(report.totals.inputTokens + report.totals.outputTokens)} tokens`} />
            <Stat label="People using AI" value={compactCount(report.totals.users)} />
            <Stat
              label="One AI message"
              value={report.planning.costPerAiUse === null ? "—" : money(report.planning.costPerAiUse)}
              note={report.planning.costPerAiUse === null ? "No messages yet" : usd(report.planning.costPerAiUse)}
            />
            <Stat
              label="One photo"
              value={report.planning.costPerPhoto === null ? "—" : money(report.planning.costPerPhoto)}
              note={report.planning.costPerPhoto === null ? "No photos yet" : usd(report.planning.costPerPhoto)}
            />
          </div>

          <Card title="For pricing">
            <dl className="planning grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-muted">A free user at the daily limit, for a month</dt>
                <dd className="planning-value font-semibold text-foreground tabular-nums">
                  {report.planning.freeUserMaxPerMonth === null ? "—" : `up to ${money(report.planning.freeUserMaxPerMonth)}`}
                </dd>
                <dd className="text-xs text-subtle">
                  {report.planning.limits.ai} AI messages and {report.planning.limits.photo} photos a day, every day
                  {report.planning.costPerPhoto === null && report.planning.limits.photo > 0 && " (photos not included: none read yet)"}
                  {report.planning.costPerAiUse === null && report.planning.limits.ai > 0 && " (AI messages not included: none yet)"}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted">An average active user, per month</dt>
                <dd className="planning-value font-semibold text-foreground tabular-nums">
                  {report.planning.activeUserPerMonth === null ? "—" : money(report.planning.activeUserPerMonth)}
                </dd>
                <dd className="text-xs text-subtle">What people actually used over these {report.days} days</dd>
              </div>
            </dl>
            {report.totals.unpricedCalls > 0 && (
              <p className="unpriced mt-4 rounded-xl px-3 py-2 text-sm" role="note">
                {compactCount(report.totals.unpricedCalls)} calls used a model with no price, so they show as ₹0:{" "}
                {report.byModel
                  .filter((row) => !row.priced)
                  .map((row) => row.model)
                  .join(", ")}
                . Add it to AI_PRICES on the server.
              </p>
            )}
          </Card>

          <Card title="Spend per day" subtitle="India time">
            <DailyChart rows={report.byDay} money={money} />
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card title="By feature">
              <ShareBars
                rows={report.byFeature.map((row) => ({ key: row.feature, name: FEATURE_NAME[row.feature], value: row.costUsd, detail: `${compactCount(row.calls)} calls` }))}
                format={money}
                empty="No AI calls yet."
              />
            </Card>
            <Card title="By model">
              {report.byModel.length === 0 ? (
                <p className="text-sm text-subtle">No AI calls yet.</p>
              ) : (
                <table className="data-table w-full text-sm">
                  <thead>
                    <tr>
                      <th scope="col">Model</th>
                      <th scope="col" className="num">Calls</th>
                      <th scope="col" className="num hide-narrow">Tokens in / out</th>
                      <th scope="col" className="num">Spend</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.byModel.map((row) => (
                      <tr key={`${row.provider}/${row.model}`}>
                        <th scope="row">
                          <span className="block whitespace-nowrap font-medium text-foreground">{row.model}</span>
                          <span className="block text-xs text-subtle">
                            {row.provider}
                            {!row.priced && " · no price set"}
                          </span>
                        </th>
                        <td className="num">{compactCount(row.calls)}</td>
                        <td className="num hide-narrow">
                          {compactCount(row.inputTokens)} / {compactCount(row.outputTokens)}
                        </td>
                        <td className="num">{row.priced ? money(row.costUsd) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </div>

          <Card title="Who costs the most" subtitle={`Top ${report.topUsers.length || 20} over ${report.days} days`}>
            {report.topUsers.length === 0 ? (
              <p className="text-sm text-subtle">No one has used the AI yet.</p>
            ) : (
              <UserRows
                users={report.topUsers.map((row) => ({ id: row.userId, email: row.email, plan: row.plan, detail: `${compactCount(row.calls)} calls · ${money(row.costUsd)}` }))}
              />
            )}
          </Card>
        </div>
      )}

      <Card title="Change someone’s plan" subtitle="Pro has no daily limits">
        <FindUser />
      </Card>
    </div>
  )
}

const Card: FC<{ title: string; subtitle?: string; children: ReactNode }> = ({ title, subtitle, children }) => {
  const id = useId()
  return (
    <section className="rounded-2xl p-5" style={cardStyle} aria-labelledby={id}>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id={id} className="font-bold text-foreground" style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title-sm)" }}>
          {title}
        </h2>
        {subtitle && <span className="text-xs text-subtle">{subtitle}</span>}
      </div>
      {children}
    </section>
  )
}

const Stat: FC<{ label: string; value: string; note?: string; hero?: boolean }> = ({ label, value, note, hero }) => (
  <div className={`stat-tile rounded-2xl p-4 ${hero ? "hero" : ""}`} style={cardStyle}>
    <p className="text-sm text-muted">{label}</p>
    <p className="stat-value font-semibold text-foreground tabular-nums">{value}</p>
    {note && <p className="text-xs text-subtle tabular-nums">{note}</p>}
  </div>
)

/** A clean top for the axis: 1, 2 or 5 times a power of ten. */
function niceMax(value: number): number {
  if (value <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 5, 10].find((multiple) => multiple * power >= value)!
  return step * power
}

const DailyChart: FC<{ rows: UsageReport["byDay"]; money: (usd: number) => string }> = ({ rows, money }) => {
  const [active, setActive] = useState<number | null>(null)
  const top = niceMax(Math.max(...rows.map((row) => row.costUsd), 0))
  const label = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
  const shown = active === null ? null : rows[active]
  const total = rows.reduce((sum, row) => sum + row.costUsd, 0)

  if (total === 0) return <p className="text-sm text-subtle">No spend in this period.</p>

  return (
    <div>
      <div className="daily-chart relative" onPointerLeave={() => setActive(null)}>
        <div className="daily-axis" aria-hidden="true">
          <span style={{ bottom: "100%" }}>{money(top)}</span>
          <span style={{ bottom: "50%" }}>{money(top / 2)}</span>
          <span style={{ bottom: "0%" }}>₹0</span>
        </div>
        <div className="daily-plot" role="img" aria-label={`Spend per day, ${rows.length} days, ${money(total)} in all. The table below has every day.`}>
          <div className="daily-grid" aria-hidden="true">
            <i style={{ bottom: "100%" }} />
            <i style={{ bottom: "50%" }} />
            <i style={{ bottom: "0%" }} />
          </div>
          <div className="daily-columns">
            {rows.map((row, index) => (
              <div
                key={row.day}
                className={`daily-slot ${active === index ? "active" : ""}`}
                onPointerEnter={() => setActive(index)}
                onPointerDown={() => setActive(index)}
              >
                <span className="daily-bar" style={{ height: `${(row.costUsd / top) * 100}%` }} />
              </div>
            ))}
          </div>
          {shown && active !== null && (
            <div
              className="chart-tooltip popover"
              role="status"
              style={{ left: `${((active + 0.5) / rows.length) * 100}%`, transform: `translateX(${active > rows.length / 2 ? "-100%" : "0"})` }}
            >
              <p className="font-semibold text-foreground">{label(shown.day)}</p>
              <p className="tabular-nums">{money(shown.costUsd)}</p>
              <p className="text-subtle tabular-nums">{compactCount(shown.calls)} calls</p>
            </div>
          )}
        </div>
        <div className="daily-dates text-subtle" aria-hidden="true">
          <span>{label(rows[0]!.day)}</span>
          <span>{label(rows[rows.length - 1]!.day)}</span>
        </div>
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-semibold text-muted">Show as a table</summary>
        <table className="data-table mt-2 w-full text-sm">
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col" className="num">Calls</th>
              <th scope="col" className="num">Spend</th>
            </tr>
          </thead>
          <tbody>
            {[...rows].reverse().map((row) => (
              <tr key={row.day}>
                <th scope="row">{label(row.day)}</th>
                <td className="num">{compactCount(row.calls)}</td>
                <td className="num">{money(row.costUsd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}

/** Horizontal bars, biggest first, each labelled with its value. */
const ShareBars: FC<{ rows: { key: string; name: string; value: number; detail: string }[]; format: (usd: number) => string; empty: string }> = ({ rows, format, empty }) => {
  if (rows.length === 0) return <p className="text-sm text-subtle">{empty}</p>
  const largest = Math.max(...rows.map((row) => row.value), 0)
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => (
        <li key={row.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium text-foreground">{row.name}</span>
            <span className="tabular-nums text-foreground">{format(row.value)}</span>
          </div>
          <div className="share-track mt-1.5 rounded-full" aria-hidden="true">
            <div className="share-fill rounded-full" style={{ width: `${largest > 0 ? Math.max(2, (row.value / largest) * 100) : 0}%` }} />
          </div>
          <p className="mt-1 text-xs text-subtle tabular-nums">{row.detail}</p>
        </li>
      ))}
    </ul>
  )
}

type Row = { id: string; email: string | null; plan: Plan; detail?: string }

const UserRows: FC<{ users: Row[] }> = ({ users }) => (
  <ul className="flex flex-col">
    {users.map((user) => (
      <UserRow key={user.id} user={user} />
    ))}
  </ul>
)

const UserRow: FC<{ user: Row }> = ({ user }) => {
  const [plan, setPlan] = useState<Plan>(user.plan)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const next: Plan = plan === "PRO" ? "FREE" : "PRO"
  const name = user.email ?? "No email"

  async function change() {
    setBusy(true)
    setError(null)
    try {
      setPlan(await setUserPlan(user.id, next))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Couldn’t change the plan.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="user-row flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="break-all text-sm font-medium text-foreground">{name}</p>
        {user.detail && <p className="text-xs text-subtle tabular-nums">{user.detail}</p>}
      </div>
      <span className={`plan-badge rounded-full px-2.5 py-0.5 text-xs font-semibold ${plan === "PRO" ? "pro" : ""}`}>{plan === "PRO" ? "Pro" : "Free"}</span>
      <button
        type="button"
        disabled={busy}
        onClick={() => void change()}
        aria-label={`Move ${name} to ${next === "PRO" ? "Pro" : "Free"}`}
        className="btn-ghost rounded-xl px-3 py-1.5 text-sm font-semibold disabled:opacity-60"
        style={{ border: "1px solid var(--color-border)" }}
      >
        {busy ? "Saving…" : next === "PRO" ? "Make Pro" : "Make Free"}
      </button>
      {error && (
        <p role="alert" className="basis-full text-xs text-danger">
          {error}
        </p>
      )}
    </li>
  )
}

const FindUser: FC = () => {
  const [query, setQuery] = useState("")
  const [users, setUsers] = useState<PlanUser[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function search(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      setUsers(await findUsers(query.trim()))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Couldn’t search.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <form className="flex gap-2" onSubmit={search} role="search">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Email, or part of it"
          aria-label="Find by email"
          className="field min-w-0 flex-1 rounded-xl px-3 py-2 text-sm"
        />
        <button type="submit" disabled={busy} className="btn-primary rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60">
          Find
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
      {users && users.length === 0 && <p className="mt-3 text-sm text-subtle">No one matches.</p>}
      {users && users.length > 0 && (
        <div className="mt-2">
          <UserRows users={users} />
        </div>
      )}
    </div>
  )
}

export default AdminPage
