import type { FC } from "react"
import { CardListSkeleton } from "../components/Skeleton"
import EmptyState from "../components/EmptyState"
import FinancialInsightCard from "../components/insights/FinancialInsightCard"
import { useFinancialInsights } from "../hooks/useFinancialInsights"
import type { FinancialInsight } from "../types/insight"

export type InsightsViewProps = {
  insights: FinancialInsight[]
  isLoading: boolean
  error: string | null
  onRetry: () => void
  monthLabel: string
}

export function currentInsightMonth(now = new Date()): string {
  return now.toLocaleDateString("en-IN", { month: "long", year: "numeric" })
}

export const InsightsView: FC<InsightsViewProps> = ({ insights, isLoading, error, onRetry, monthLabel }) => {
  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6" style={{ maxWidth: "960px" }}>
      <div>
        <h2
          className="font-semibold text-foreground"
          style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-lg)", letterSpacing: "var(--tracking-display)" }}
        >
          Your money, at a glance.
        </h2>
        <p className="text-sm text-muted mt-1">
          These notes are for {monthLabel}. The list always reflects the current month.
        </p>
      </div>

      {isLoading && (
        <CardListSkeleton label="Loading insights" className="grid gap-4 md:grid-cols-2" />
      )}

      {!isLoading && error && (
        <div className="rounded-2xl p-6 text-center bg-surface border border-border">
          <p className="text-sm text-foreground">{error}</p>
          <button type="button" onClick={onRetry} className="btn-primary mt-4 px-4 py-2 rounded-xl text-sm font-semibold">
            Try again
          </button>
        </div>
      )}

      {!isLoading && !error && insights.length === 0 && (
        <EmptyState
          title="No insights yet"
          description="Keep tracking your money and we'll surface useful patterns here."
        />
      )}

      {!isLoading && !error && insights.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {insights.map((insight) => (
            <FinancialInsightCard key={`${insight.type}:${insight.title}`} insight={insight} />
          ))}
        </div>
      )}
    </div>
  )
}

const InsightsPage: FC = () => {
  const { insights, isLoading, error, reload } = useFinancialInsights()

  return (
    <InsightsView
      insights={insights}
      isLoading={isLoading}
      error={error}
      onRetry={reload}
      monthLabel={currentInsightMonth()}
    />
  )
}

export default InsightsPage
