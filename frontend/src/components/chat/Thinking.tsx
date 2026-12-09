import type { FC } from "react"
import { formatTransactionDate } from "../../lib/formatInr"
import { instantEntry, type QuickEntry } from "../../lib/quickEntry"
import { Bar } from "../Skeleton"
import { TransactionLine } from "./TransactionLine"

/** "450 swiggy" will come back as one saved row; a question as a line and a card. */
export function looksLikeEntry(text: string): boolean {
  return /\d/.test(text) && !/\?\s*$/.test(text.trim())
}

const Row: FC = () => (
  <div className="flex items-center gap-3">
    <Bar width={36} height={36} radius={12} />
    <span className="flex flex-col gap-2 flex-1">
      <Bar width="45%" height={12} />
      <Bar width="30%" height={10} />
    </span>
    <Bar width={56} height={12} />
  </div>
)

/**
 * While Milo works, the answer's shape is already there and fills in when it
 * arrives, so the wait reads as loading rather than as nothing happening.
 * Appears after a short delay (skeleton-group), so instant replies never flash it.
 */
export const Thinking: FC<{ about: string; now?: Date }> = ({ about, now = new Date() }) => {
  const instant = instantEntry(about)
  if (instant) return <Saving entry={instant} now={now} />
  const entry = looksLikeEntry(about)
  return (
    <div role="status" aria-busy="true" className="thinking skeleton-group flex flex-col gap-3">
      <span className="sr-only">Milo is typing…</span>
      {!entry && (
        <div className="flex flex-col gap-2 pt-1" aria-hidden="true">
          <Bar width="62%" height={13} />
          <Bar width="38%" height={13} />
        </div>
      )}
      <div className="card-stack chat-card rounded-2xl px-4 py-3 flex flex-col gap-4" aria-hidden="true">
        <Row />
        {!entry && <Row />}
      </div>
    </div>
  )
}

/**
 * "450 swiggy" is saved without the AI, so its row is known before the reply:
 * show it at once, in the same place and size as the saved card that replaces
 * it. Only the category waits for the server.
 */
const Saving: FC<{ entry: QuickEntry; now: Date }> = ({ entry, now }) => {
  const date = new Date(now)
  if (entry.day === "yesterday") date.setDate(date.getDate() - 1)
  const when = entry.day === "yesterday" ? "Yesterday" : formatTransactionDate(date.toISOString())
  return (
    <div role="status" aria-busy="true" className="thinking instant-entry flex flex-col gap-3">
      <span className="sr-only">Saving…</span>
      <div className="card-stack chat-card settled rounded-2xl px-4 py-3 flex flex-col gap-3" aria-hidden="true">
        <TransactionLine
          type={entry.type}
          amount={entry.amount}
          merchant={entry.merchant}
          category={null}
          date={date.toISOString()}
          detail={when}
          status={
            <span className="saving-word shrink-0 font-semibold text-muted" style={{ fontSize: "var(--text-2xs)" }}>
              Saving…
            </span>
          }
        />
      </div>
    </div>
  )
}
