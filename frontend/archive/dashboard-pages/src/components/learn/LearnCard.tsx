import type { FC, ReactNode } from "react"
import { Link } from "react-router-dom"
import type { LearnArticle } from "../../data/learnArticles"
import { learnArticlePath } from "../../lib/routes"

const iconPaths: Record<LearnArticle["icon"], ReactNode> = {
  sparkles: (
    <>
      <path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3z" />
      <path d="M19 14l.7 2.1L22 17l-2.3.7L19 20l-.7-2.3L16 17l2.3-.9L19 14z" />
    </>
  ),
  receipt: (
    <>
      <path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21V3z" />
      <path d="M9 8h6M9 12h6" />
    </>
  ),
  chart: (
    <>
      <path d="M4 19V5" />
      <path d="M4 19h16" />
      <path d="M8 15v-3M12 15V8M16 15v-5" />
    </>
  ),
  book: (
    <>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" />
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 8H20" />
    </>
  ),
  list: (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v6l4 2" />
    </>
  ),
  scale: (
    <>
      <path d="M12 3v18M8 21h8" />
      <path d="M12 6l6 3-6 3-6-3 6-3z" />
    </>
  ),
  flag: (
    <>
      <path d="M5 21V4" />
      <path d="M5 4h10l-1.5 3L15 10H5" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3l8 3v6c0 5-3.4 7.8-8 9-4.6-1.2-8-4-8-9V6l8-3z" />
      <path d="M9 12l2 2 4-4" />
    </>
  ),
}

export const LearnCard: FC<{ article: LearnArticle }> = ({ article }) => (
  <article
    className="flex flex-col rounded-2xl p-5 h-full"
    style={{
      background: "var(--color-surface)",
      border: "1px solid var(--color-border)",
    }}
  >
    <span
      aria-hidden="true"
      className="w-10 h-10 rounded-xl flex items-center justify-center mb-4"
      style={{ background: "var(--color-olive-soft)", color: "var(--color-olive)" }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {iconPaths[article.icon]}
      </svg>
    </span>
    <h3
      className="font-bold text-foreground"
      style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-base)", letterSpacing: "var(--tracking-display)" }}
    >
      {article.title}
    </h3>
    <p className="text-sm text-muted mt-2 flex-1" style={{ lineHeight: 1.55 }}>
      {article.description}
    </p>
    <p className="text-xs text-subtle mt-4 flex items-center gap-2">
      <span aria-hidden="true">◷</span>
      <span>{article.readingTime}</span>
      <span aria-hidden="true">·</span>
      <Link
        to={learnArticlePath(article.slug)}
        className="font-semibold"
        style={{ color: "var(--color-olive)" }}
      >
        Read more →
      </Link>
    </p>
  </article>
)
