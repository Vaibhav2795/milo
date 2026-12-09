import type { FC } from "react"
import { askMilo } from "../../lib/askMilo"
import { formatInr } from "../../lib/formatInr"
import { categoryGlyph, categoryTone } from "../../lib/transactionDisplay"
import { Glyph, toneStyle } from "../Glyph"
import { budgetColor } from "./ItemLine"

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]

type Props = {
  year: number
  month: number
  income: string
  expenses: string
  transfers: string
  netSavings: string
  categories?: { name: string; amount: string }[]
}

/** The month at a glance: what went out is the headline, with income and what's left beside it. */
export const SummaryCard: FC<Props> = ({ year, month, income, expenses, transfers, netSavings, categories = [] }) => {
  const net = Number(netSavings)
  const hasIncome = Number(income) > 0
  const spentShare = Number(income) > 0 ? Math.min(1, Number(expenses) / Number(income)) : null

  return (
    <article className="chat-card rounded-2xl p-4 flex flex-col gap-4" aria-label={`${MONTHS[month - 1]} ${year} summary`}>
      <div>
        <p className="text-muted" style={{ fontSize: "var(--text-ui)" }}>
          Spent in {MONTHS[month - 1]}
        </p>
        <p
          className="font-bold text-foreground tabular-nums"
          style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-display)", letterSpacing: "var(--tracking-display)" }}
        >
          {formatInr(expenses)}
        </p>
        {spentShare !== null && (
          <div
            className="mt-2 h-1.5 rounded-full overflow-hidden"
            style={{ background: "var(--color-border)" }}
            role="img"
            aria-label={`${Math.round(spentShare * 100)}% of income spent`}
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${spentShare * 100}%`,
                background: budgetColor(spentShare * 100),
              }}
            />
          </div>
        )}
      </div>
      <dl className={`grid gap-3 ${hasIncome ? "grid-cols-3" : "grid-cols-2"}`}>
        <Stat label="Income" value={formatInr(income)} color="var(--color-income)" />
        <Stat label="Sent" value={formatInr(transfers)} color="var(--color-foreground)" />
        {/* Without income logged, "overspent" would only mean "income not logged yet". */}
        {hasIncome && (
          <Stat
            label={net < 0 ? "Overspent" : "Left"}
            value={formatInr(String(Math.abs(net)))}
            color={net < 0 ? "var(--color-danger)" : "var(--color-foreground)"}
          />
        )}
      </dl>
      {categories.length > 0 && <CategoryBars categories={categories} total={Number(expenses)} />}
    </article>
  )
}

const Stat: FC<{ label: string; value: string; color: string }> = ({ label, value, color }) => (
  <div className="min-w-0">
    <dt className="text-muted" style={{ fontSize: "var(--text-ui)" }}>
      {label}
    </dt>
    <dd className="font-semibold tabular-nums truncate" style={{ fontSize: "var(--text-title-sm)", color }}>
      {value}
    </dd>
  </div>
)

/**
 * Where the money went: one bar per category, scaled to the biggest. Tapping
 * one asks Milo for that category's spending this month (no AI needed).
 */
const CategoryBars: FC<{ categories: { name: string; amount: string }[]; total: number }> = ({ categories, total }) => {
  const largest = Math.max(...categories.map((category) => Number(category.amount)), 1)
  return (
    <div className="flex flex-col gap-1 -mx-2">
      <h3 className="text-muted px-2" style={{ fontSize: "var(--text-ui)" }}>
        Where it went
      </h3>
      <ul className="flex flex-col">
        {categories.map((category) => {
          const amount = Number(category.amount)
          const share = total > 0 ? Math.round((amount / total) * 100) : null
          return (
            <li key={category.name}>
              <button
                type="button"
                onClick={() => askMilo(`/expenses ${category.name} month`)}
                className="category-bar w-full text-left rounded-xl px-2 py-1.5 flex items-center gap-3"
                aria-label={`${category.name}: ${formatInr(category.amount)}${share !== null ? `, ${share}% of spending` : ""}. Show these`}
              >
                <span className="shrink-0 rounded-lg p-1.5" style={toneStyle(categoryTone(category.name))} aria-hidden="true">
                  <Glyph name={categoryGlyph(category.name)} size={14} />
                </span>
                <span className="flex-1 min-w-0 flex flex-col gap-1">
                  <span className="flex items-baseline gap-3">
                    <span className="flex-1 truncate text-foreground" style={{ fontSize: "var(--text-ui)" }}>
                      {category.name}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-foreground" style={{ fontSize: "var(--text-ui)" }}>
                      {formatInr(category.amount)}
                    </span>
                  </span>
                  <span className="h-1.5 rounded-full overflow-hidden" style={{ background: "var(--color-border)" }} aria-hidden="true">
                    <span
                      className="category-bar-fill block h-full rounded-full"
                      style={{ width: `${Math.max(2, (amount / largest) * 100)}%`, background: toneStyle(categoryTone(category.name)).color }}
                    />
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
