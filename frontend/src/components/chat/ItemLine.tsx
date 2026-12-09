import type { FC, ReactNode } from "react"
import ProgressFill from "../ProgressFill"
import { formatInr, formatSignedAmount, formatTransactionDate } from "../../lib/formatInr"
import { categoryGlyph, categoryTone, transactionGlyph, transactionTone } from "../../lib/transactionDisplay"
import { IconTile, type GlyphName, type Tone } from "../Glyph"
import type { BudgetSummary, Frequency, GoalSummary, RecurringSummary, RuleSummary } from "../../types/chat"

type Props = {
  icon: GlyphName
  /** The icon tile's hue. */
  tone?: Tone
  title: string
  subtitle?: string
  value?: string
  valueColor?: string
  /** 0–100; draws a bar under the text. */
  progress?: number
  progressColor?: string
  /** Dims the line and strikes the value (undone, deleted). */
  struck?: boolean
  /** A short word under the value, e.g. "✓ Set". */
  status?: ReactNode
  trailing?: ReactNode
}

/** One row on a card: icon, what it is, a detail line and an amount. */
export const ItemLine: FC<Props> = ({
  icon,
  tone = "grey",
  title,
  subtitle,
  value,
  valueColor = "var(--color-foreground)",
  progress,
  progressColor = "var(--color-meter)",
  struck,
  status,
  trailing,
}) => (
  <div className="flex items-center gap-3 min-w-0" style={{ opacity: struck ? 0.55 : 1 }}>
    <IconTile icon={icon} tone={tone} />
    <span className="flex flex-col min-w-0 flex-1">
      <span className="flex items-baseline gap-3 min-w-0">
        <span className="truncate font-semibold text-foreground flex-1" style={{ fontSize: "var(--text-title-sm)" }}>
          {title}
        </span>
        {value && (
          <span
            className="font-semibold shrink-0 tabular-nums"
            style={{ fontSize: "var(--text-title-sm)", color: valueColor, textDecoration: struck ? "line-through" : undefined }}
          >
            {value}
          </span>
        )}
      </span>
      {(subtitle || status) && (
        <span className="flex items-baseline gap-3 min-w-0">
          <span className="truncate text-muted flex-1" style={{ fontSize: "var(--text-ui)" }}>
            {subtitle}
          </span>
          {status}
        </span>
      )}
      {progress !== undefined && (
        <span
          className="mt-1.5 block h-1.5 rounded-full overflow-hidden"
          style={{ background: "var(--color-border)" }}
          role="img"
          aria-label={`${Math.round(progress)}%`}
        >
          <ProgressFill percent={progress} color={progressColor} />
        </span>
      )}
    </span>
    {trailing}
  </div>
)

/* ---------- How each kind of thing reads as a line ---------- */

export const FREQUENCY: Record<Frequency, string> = {
  DAILY: "Daily",
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
  YEARLY: "Yearly",
}

/** `Jun 2027`, for goal dates. */
export function formatMonthYear(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleDateString("en-IN", { month: "short", year: "numeric" })
}

export function budgetColor(percentage: number): string {
  if (percentage >= 100) return "var(--color-danger)"
  if (percentage >= 80) return "var(--color-warning)"
  return "var(--color-meter)"
}

export function budgetLine(budget: BudgetSummary): Props {
  const over = budget.percentage >= 100
  return {
    icon: categoryGlyph(budget.category),
    tone: categoryTone(budget.category),
    title: budget.category,
    subtitle: over
      ? `${formatInr(budget.spent)} spent · over by ${formatInr(String(Number(budget.spent) - Number(budget.amount)))}`
      : `${formatInr(budget.spent)} spent · ${formatInr(String(Number(budget.amount) - Number(budget.spent)))} left`,
    value: formatInr(budget.amount),
    progress: budget.percentage,
    // Spending isn't progress: neutral until it's close, then amber, then red.
    progressColor: budgetColor(budget.percentage),
  }
}

export function goalLine(goal: GoalSummary): Props {
  const by = goal.targetDate ? ` · by ${formatMonthYear(goal.targetDate)}` : ""
  return {
    icon: goal.status === "COMPLETED" ? "flag" : "target",
    tone: "green",
    title: goal.name,
    subtitle: `${formatInr(goal.saved)} saved${by}`,
    value: formatInr(goal.targetAmount),
    progress: goal.percentage,
    progressColor: "var(--color-income)",
  }
}

export function recurringLine(item: RecurringSummary): Props {
  const detail = item.isActive ? `next ${formatTransactionDate(item.nextRunDate)}` : "Paused"
  // An EMI says when it's done: "ends Nov 2029".
  const ends = item.endDate ? ` · ends ${formatMonthYear(item.endDate)}` : ""
  return {
    icon: transactionGlyph(item.type, item.category),
    tone: transactionTone(item.type, item.category),
    title: item.merchant ?? "Repeating payment",
    subtitle: `${FREQUENCY[item.frequency]} · ${detail}${ends}`,
    // Not spent yet: just the amount. It becomes a transaction (with its sign) once paid.
    value: formatInr(item.amount),
    valueColor: item.isActive ? undefined : "var(--color-muted)",
  }
}

export function ruleLine(rule: RuleSummary): Props {
  return {
    icon: categoryGlyph(rule.category),
    tone: categoryTone(rule.category),
    title: rule.merchant,
    subtitle: `Always ${rule.category}`,
  }
}
