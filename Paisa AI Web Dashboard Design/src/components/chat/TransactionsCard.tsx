import { useState, type FC } from "react"
import { formatInr } from "../../lib/formatInr"
import type { TransactionSummary } from "../../types/chat"
import { TransactionLine } from "./TransactionLine"

type Props = {
  items: TransactionSummary[]
  total: number
  hasMore: boolean
  /** Ids deleted from the edit sheet since this card arrived. */
  removed: Set<string>
  /** Just edited: its row flashes once. */
  changed?: string | null
  onOpen: (id: string) => void
  /** Loads the next rows into this list; absent when there's nothing more (or no way to ask). */
  onMore?: () => Promise<void>
}

/** Matches the server's LIST_ROWS: each "Show more" adds this many. */
const PAGE = 6

/** A short list Milo found. Tap a row to see or change it. */
export const TransactionsCard: FC<Props> = ({ items, total, hasMore, removed, changed, onOpen, onMore }) => {
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const visible = items.filter((item) => !removed.has(item.id))
  if (visible.length === 0) return null

  const gone = items.length - visible.length
  const left = Math.max(0, total - gone - visible.length)

  async function more() {
    if (!onMore || loading) return
    setLoading(true)
    setFailed(false)
    try {
      await onMore()
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }

  const spent = visible.filter((item) => item.type === "EXPENSE").reduce((sum, item) => sum + Number(item.amount), 0)

  return (
    <article className="chat-card rounded-2xl py-2 flex flex-col" aria-label="Transactions">
      <ul className="flex flex-col">
        {visible.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onOpen(item.id)}
              className={`row-button w-full text-left px-4 py-2.5 ${changed === item.id ? "row-flash" : ""}`}
              aria-label={`${item.merchant ?? "Transaction"}, ${formatInr(item.amount)}. Open`}
            >
              <TransactionLine {...item} />
            </button>
          </li>
        ))}
      </ul>
      <p
        className="px-4 pt-2 pb-1 flex justify-between gap-3 text-muted"
        style={{ fontSize: "var(--text-ui)", borderTop: "1px solid var(--color-border)" }}
      >
        <span aria-live="polite">
          {hasMore ? `Showing ${visible.length} of ${visible.length + left}` : `${visible.length} ${visible.length === 1 ? "transaction" : "transactions"}`}
        </span>
        {hasMore && onMore && left > 0 && (
          <button
            type="button"
            onClick={() => void more()}
            disabled={loading}
            className="show-more font-semibold text-foreground inline-flex items-center gap-1.5 disabled:opacity-70"
          >
            {loading && <span className="spinner" aria-hidden="true" />}
            {failed ? "Couldn't load · Retry" : left <= PAGE ? `Show ${left === 1 ? "the last one" : `the other ${left}`}` : `Show ${PAGE} more`}
          </button>
        )}
        {!hasMore && spent > 0 && (
          <span>
            Spent <span className="font-semibold text-foreground tabular-nums">{formatInr(String(spent))}</span>
          </span>
        )}
      </p>
    </article>
  )
}
