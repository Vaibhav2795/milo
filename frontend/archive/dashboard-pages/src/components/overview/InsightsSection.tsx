import { type FC } from "react"
import EmptyState from "../EmptyState"
import { buildInsights } from "../../lib/insights"
import type { DashboardOverview } from "../../types/dashboard"
import InsightCard from "./InsightCard"

const InsightsSection: FC<{ overview: DashboardOverview }> = ({ overview }) => {
  const insights = buildInsights(overview)

  return (
    <section className="flex flex-col gap-4">
      <h2
        className="font-bold text-foreground"
        style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title-sm)", letterSpacing: "var(--tracking-display)" }}
      >
        Insights
      </h2>
      {insights.length === 0 ? (
        <EmptyState
          title="Insights will show up here"
          description="Spending and savings notes show up once this month has activity."
        />
      ) : (
        <div className="grid gap-4 grid-cols-1 md:grid-cols-2">
          {insights.map((insight) => (
            <InsightCard key={insight.id} text={insight.text} tone={insight.tone} />
          ))}
        </div>
      )}
    </section>
  )
}

export default InsightsSection
