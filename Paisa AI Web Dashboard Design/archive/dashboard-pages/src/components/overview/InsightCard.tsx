import { type FC } from "react"
import type { InsightTone } from "../../lib/insights"

type Props = {
  text: string
  tone: InsightTone
}

const toneStyle: Record<InsightTone, { label: string; background: string; color: string }> = {
  savings: { label: "Savings", background: "var(--color-olive-soft)", color: "var(--color-income)" },
  spending: { label: "Spending", background: "var(--color-primary-soft)", color: "var(--color-expense)" },
  warning: { label: "Budget", background: "var(--color-warning-soft)", color: "var(--color-warning)" },
  over: { label: "Over budget", background: "var(--color-danger-soft)", color: "var(--color-danger)" },
  empty: { label: "Budgets", background: "var(--color-background)", color: "var(--color-muted)" },
}

const InsightCard: FC<Props> = ({ text, tone }) => {
  const style = toneStyle[tone]

  return (
    <article
      className="rounded-2xl p-5 flex flex-col gap-3 min-w-0 bg-surface border border-border"
      style={{ boxShadow: "var(--shadow-card)" }}
    >
      <span
        className="self-start text-xs font-semibold px-2 py-0.5 rounded-full"
        style={{ background: style.background, color: style.color }}
      >
        {style.label}
      </span>
      <p
        className="text-muted leading-relaxed"
        style={{ fontSize: "var(--text-ui)", lineHeight: 1.6 }}
      >
        {text}
      </p>
    </article>
  )
}

export default InsightCard
