import type { FC } from "react"
import { learnArticles } from "../data/learnArticles"
import { LearnCard } from "../components/learn/LearnCard"

const LearnPage: FC = () => (
  <div className="flex flex-col gap-6 p-6" style={{ maxWidth: "1080px" }}>
    <div>
      <h2
        className="font-bold text-foreground"
        style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title)", letterSpacing: "var(--tracking-display)" }}
      >
        Learn
      </h2>
      <p className="text-sm text-muted mt-1">
        Practical guides to help you get more out of Milo.
      </p>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {learnArticles.map((article) => (
        <LearnCard key={article.slug} article={article} />
      ))}
    </div>
  </div>
)

export default LearnPage
