import type { FC, ReactNode } from "react"
import type { FinancialInsight, InsightType } from "../../types/insight"

const treatment: Record<InsightType, { label: string; background: string; color: string; icon: ReactNode }> = {
  SAVINGS_RATE: {
    label: "Savings",
    background: "var(--color-olive-soft)",
    color: "var(--color-income)",
    icon: <path d="M12 19V5M5 12l7-7 7 7" />,
  },
  TOP_CATEGORY: {
    label: "Category",
    background: "var(--color-primary-soft)",
    color: "var(--color-expense)",
    icon: <path d="M4 6h16M4 12h16M4 18h10" />,
  },
  TOP_MERCHANT: {
    label: "Merchant",
    background: "var(--color-background)",
    color: "var(--color-foreground)",
    icon: <path d="M4 7h16l-1 12H5L4 7zM8 7V5a4 4 0 0 1 8 0v2" />,
  },
  BUDGET_WARNING: {
    label: "Budget",
    background: "var(--color-warning-soft)",
    color: "var(--color-warning)",
    icon: <path d="M12 8v5M12 17h.01M12 3l9 16H3L12 3z" />,
  },
  OVER_BUDGET: {
    label: "Over budget",
    background: "var(--color-danger-soft)",
    color: "var(--color-danger)",
    icon: <path d="M12 8v5M12 17h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" />,
  },
  TOTAL_SPENDING: {
    label: "Spending",
    background: "var(--color-primary-soft)",
    color: "var(--color-expense)",
    icon: <path d="M4 16l5-5 4 4 7-8" />,
  },
}

const FinancialInsightCard: FC<{ insight: FinancialInsight }> = ({ insight }) => {
  const style = treatment[insight.type]

  return (
    <article
      className="rounded-2xl p-5 flex flex-col gap-3 min-w-0 bg-surface border border-border"
      style={{ boxShadow: "var(--shadow-card)" }}
    >
      <span
        className="self-start inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-1 rounded-full"
        style={{ background: style.background, color: style.color }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {style.icon}
        </svg>
        {style.label}
      </span>
      <h2
        className="font-semibold text-foreground"
        style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-base)", letterSpacing: "var(--tracking-display)", lineHeight: 1.35 }}
      >
        {insight.title}
      </h2>
      <p className="text-sm text-muted leading-relaxed">
        {insight.description}
      </p>
    </article>
  )
}

export default FinancialInsightCard
