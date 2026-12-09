import type { FC } from "react"
import { Link, useParams } from "react-router-dom"
import { LearnCard } from "../components/learn/LearnCard"
import { learnArticleBySlug, learnArticles, type LearnBlock } from "../data/learnArticles"
import { pagePath } from "../lib/routes"

const LearnArticlePage: FC = () => {
  const { slug = "" } = useParams()
  const article = learnArticleBySlug(slug)
  const related = learnArticles.filter((item) => item.slug !== slug).slice(0, 3)

  if (!article) {
    return (
      <div className="p-6" style={{ maxWidth: "720px" }}>
        <Link to={pagePath.learn} className="text-sm font-semibold" style={{ color: "var(--color-olive)" }}>
          ← Back to Learn
        </Link>
        <h2 className="font-bold text-foreground mt-4" style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title)" }}>
          This guide isn’t available.
        </h2>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8 p-6" style={{ maxWidth: "1080px" }}>
      <article style={{ maxWidth: "720px" }}>
        <Link to={pagePath.learn} className="text-sm font-semibold" style={{ color: "var(--color-olive)" }}>
          ← Back to Learn
        </Link>
        <h2
          className="font-bold text-foreground mt-4"
          style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-display)", letterSpacing: "var(--tracking-display)" }}
        >
          {article.title}
        </h2>
        <p className="text-sm text-subtle mt-2">
          {article.readingTime}
        </p>
        <div className="mt-6 flex flex-col gap-4">
          {article.body.map((block, index) => (
            <GuideBlock key={index} block={block} />
          ))}
        </div>
      </article>
      {related.length > 0 && (
        <section>
          <h3 className="font-bold text-foreground mb-4" style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-lg)" }}>
            Related guides
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {related.map((item) => (
              <LearnCard key={item.slug} article={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

const GuideBlock: FC<{ block: LearnBlock }> = ({ block }) => {
  switch (block.type) {
    case "h":
      return (
        <h3
          className="font-semibold text-foreground mt-2"
          style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-lg)" }}
        >
          {block.text}
        </h3>
      )
    case "p":
      return (
        <p className="text-base text-foreground" style={{ lineHeight: 1.65, maxWidth: "65ch" }}>
          {block.text}
        </p>
      )
    case "list":
      return (
        <ul className="list-disc pl-5 flex flex-col gap-1.5 text-base text-foreground" style={{ lineHeight: 1.6 }}>
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )
    case "examples":
      return (
        <ul aria-label="Things you can type" className="flex flex-wrap gap-2">
          {block.items.map((item) => (
            <li
              key={item}
              className="rounded-2xl px-3.5 py-2 text-sm text-on-accent"
              style={{ background: "var(--color-primary)" }}
            >
              {item}
            </li>
          ))}
        </ul>
      )
  }
}

export default LearnArticlePage
