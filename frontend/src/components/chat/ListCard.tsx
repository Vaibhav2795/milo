import { useState, type FC, type ReactNode } from "react"
import { useWords, type CardWords } from "../../lib/cardWords"
import type { ChatPart, Insight } from "../../types/chat"
import { IconTile, type GlyphName } from "../Glyph"
import { budgetLine, goalLine, ItemLine, recurringLine, ruleLine } from "./ItemLine"
import { RecurringSheet } from "./RecurringSheet"
import type { RecurringSummary } from "../../types/chat"

type ListPart = Extract<ChatPart, { type: "budgets" | "goals" | "recurring" | "rules" | "insights" }>

/** Budgets, goals, repeating payments, rules or insights, as one card of rows under a small header. */
/** A phone screen's worth; the rest are one tap away. */
export const LIST_ROWS = 6

export const ListCard: FC<{ part: ListPart }> = ({ part: given }) => {
  const w = useWords()
  const [all, setAll] = useState(false)
  // Repeating payments open to be changed; the card shows what was saved.
  const [edited, setEdited] = useState<Record<string, RecurringSummary | null>>({})
  const [open, setOpen] = useState<RecurringSummary | null>(null)
  const part: ListPart =
    given.type === "recurring"
      ? { ...given, items: given.items.flatMap((item) => (item.id in edited ? (edited[item.id] ? [edited[item.id]!] : []) : [item])) }
      : given
  if (part.items.length === 0) return null
  const every = rows(part, setOpen)
  // Hiding just one row saves nothing: show it.
  const shown = all || every.length <= LIST_ROWS + 1 ? every : every.slice(0, LIST_ROWS)
  const hidden = every.length - shown.length
  const title = w[part.type]
  return (
    <article className="chat-card rounded-2xl pt-3 pb-2 flex flex-col" aria-label={title}>
      <header className="list-header flex items-baseline justify-between gap-3 px-4 pb-1">
        <h2 className="font-semibold text-muted" style={{ fontSize: "var(--text-2xs)", letterSpacing: "var(--tracking-label)", textTransform: "uppercase" }}>
          {title}
        </h2>
        {total(part, w) && (
          <span className="text-muted tabular-nums" style={{ fontSize: "var(--text-ui)" }}>
            {total(part, w)}
          </span>
        )}
      </header>
      <ul className="flex flex-col">
        {shown.map((row) => (
          <li key={row.key} className="px-4 py-2.5">
            {row.node}
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="show-more self-start mx-4 mt-1 mb-1 font-semibold text-foreground"
          style={{ fontSize: "var(--text-ui)" }}
        >
          Show all {every.length}
        </button>
      )}
      {open && (
        <RecurringSheet
          item={open}
          onClose={() => setOpen(null)}
          onChanged={(item) => setEdited((current) => ({ ...current, [item.id]: item }))}
          onDeleted={() => {
            setEdited((current) => ({ ...current, [open.id]: null }))
            setOpen(null)
          }}
        />
      )}
    </article>
  )
}

const rupees = (value: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Math.round(value))

const sum = (values: (string | number)[]) => values.reduce<number>((total, value) => total + Number(value), 0)

/** The card's one number: spent of budgeted, saved of targets, or what goes out each month. */
function total(part: ListPart, w: CardWords): string | null {
  switch (part.type) {
    case "budgets":
      return w.of(rupees(sum(part.items.map((item) => item.spent))), rupees(sum(part.items.map((item) => item.amount))))
    case "goals":
      return w.of(rupees(sum(part.items.map((item) => item.saved))), rupees(sum(part.items.map((item) => item.targetAmount))))
    case "recurring": {
      const monthly = sum(
        part.items.filter((item) => item.isActive && item.type === "EXPENSE").map((item) => Number(item.amount) * PER_MONTH[item.frequency]),
      )
      return monthly > 0 ? `≈ ${rupees(monthly)} ${w.perMonth}` : null
    }
    default:
      return null
  }
}

function rows(part: ListPart, openRecurring: (item: RecurringSummary) => void): { key: string; node: ReactNode }[] {
  switch (part.type) {
    case "budgets":
      return part.items.map((item) => ({ key: item.id, node: <ItemLine {...budgetLine(item)} /> }))
    case "goals":
      return part.items.map((item) => ({ key: item.id, node: <ItemLine {...goalLine(item)} /> }))
    case "recurring":
      return part.items.map((item) => ({
        key: item.id,
        node: (
          <button
            type="button"
            onClick={() => openRecurring(item)}
            aria-label={`${item.merchant ?? "Repeating payment"}: change, pause or delete`}
            className="list-row-button w-full text-left"
          >
            <ItemLine {...recurringLine(item)} />
          </button>
        ),
      }))
    case "rules":
      return part.items.map((item) => ({ key: item.id, node: <ItemLine {...ruleLine(item)} /> }))
    case "insights":
      return part.items.map((item, index) => ({ key: `${item.type}-${index}`, node: <InsightRow insight={item} /> }))
  }
}

const INSIGHT_ICON: Record<string, GlyphName> = {
  OVER_BUDGET: "warning",
  BUDGET_WARNING: "clock",
  TOP_CATEGORY: "chart",
  TOP_MERCHANT: "store",
  SAVINGS_RATE: "sprout",
  TOTAL_SPENDING: "wallet",
}

const InsightRow: FC<{ insight: Insight }> = ({ insight }) => {
  const warning = insight.type === "OVER_BUDGET" || insight.type === "BUDGET_WARNING"
  return (
    <div className="flex items-start gap-3">
      <IconTile icon={INSIGHT_ICON[insight.type] ?? "sparkle"} tone={warning ? "danger" : "purple"} />
      <span className="flex flex-col min-w-0">
        <span className="font-semibold text-foreground" style={{ fontSize: "var(--text-title-sm)" }}>
          {insight.title}
        </span>
        <span className="text-muted" style={{ fontSize: "var(--text-ui)" }}>
          {insight.description}
        </span>
      </span>
    </div>
  )
}

const PER_MONTH = { DAILY: 30, WEEKLY: 52 / 12, MONTHLY: 1, YEARLY: 1 / 12 } as const
