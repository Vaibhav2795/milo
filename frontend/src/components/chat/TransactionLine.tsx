import type { FC, ReactNode } from "react"
import { formatSignedAmount, formatTransactionDate } from "../../lib/formatInr"
import { transactionGlyph, transactionTone } from "../../lib/transactionDisplay"
import { IconTile } from "../Glyph"
import type { TransactionKind } from "../../types/chat"

const amountColor: Record<TransactionKind, string> = {
  EXPENSE: "var(--color-foreground)",
  INCOME: "var(--color-income)",
  TRANSFER: "var(--color-transfer)",
}

type Props = {
  type: TransactionKind
  amount: string
  merchant: string | null
  category: string | null
  date: string
  /** Dims the line and strikes the amount (undone, deleted). */
  struck?: boolean
  /** A short word under the amount, e.g. "✓ Saved". */
  status?: ReactNode
  trailing?: ReactNode
  /** Replaces "category · date", e.g. while the category isn't known yet. */
  detail?: string
  /** Stands in for the category word (a chip to change it). */
  categorySlot?: ReactNode
  /** Makes the whole row open the transaction; controls in it keep their own taps. */
  onOpen?: () => void
  openLabel?: string
}

/** One transaction: icon, who, category and date, and the signed amount. */
export const TransactionLine: FC<Props> = ({ type, amount, merchant, category, date, struck, status, trailing, detail, categorySlot, onOpen, openLabel }) => {
  const missingAmount = !(Number(amount) > 0)
  const label = type === "INCOME" ? "Income" : type === "TRANSFER" ? "Transfer" : category ?? "Other"
  // Income often has no payer worth naming ("/income 120000"): call it what it is.
  const unnamed = type === "INCOME" ? "Income" : "No name yet"

  return (
    <div className={`flex items-center gap-3 min-w-0 ${onOpen ? "openable-row relative" : ""}`} style={{ opacity: struck ? 0.55 : 1 }}>
      <IconTile icon={transactionGlyph(type, category)} tone={transactionTone(type, category)} />
      <span className="flex flex-col min-w-0 flex-1">
        <span className="flex items-baseline gap-3 min-w-0">
          {onOpen ? (
            // The name is the row's button; its ::after stretches over the whole row.
            <button
              type="button"
              onClick={onOpen}
              aria-label={openLabel}
              className="row-open truncate text-left font-semibold text-foreground flex-1"
              style={{ fontSize: "var(--text-title-sm)" }}
            >
              {merchant ?? unnamed}
            </button>
          ) : (
            <span className="truncate font-semibold text-foreground flex-1" style={{ fontSize: "var(--text-title-sm)" }}>
              {merchant ?? unnamed}
            </span>
          )}
          <span
            className="font-semibold shrink-0 tabular-nums"
            style={{
              fontSize: "var(--text-title-sm)",
              color: missingAmount ? "var(--color-subtle)" : amountColor[type],
              textDecoration: struck ? "line-through" : undefined,
            }}
          >
            {missingAmount ? "₹ —" : formatSignedAmount(type, amount)}
          </span>
        </span>
        {/* With large text, the status and the date move to a line of their own rather than overlap. */}
        <span className="flex flex-wrap items-baseline gap-x-3 min-w-0">
          {categorySlot && !detail ? (
            <span className="row-meta flex flex-wrap items-center gap-x-1 text-muted flex-1" style={{ fontSize: "var(--text-ui)" }}>
              {categorySlot}
              <span className="shrink-0 whitespace-nowrap">· {formatTransactionDate(date)}</span>
            </span>
          ) : (
            <span className="truncate text-muted flex-1" style={{ fontSize: "var(--text-ui)" }}>
              {detail ?? `${label} · ${formatTransactionDate(date)}`}
            </span>
          )}
          {status}
        </span>
      </span>
      {trailing}
    </div>
  )
}
