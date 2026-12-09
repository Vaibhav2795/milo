import type { TransactionRecord } from "../types/transaction"

export type TransactionDateGroup = {
  label: string
  transactions: TransactionRecord[]
}

export function groupTransactionsByDate(transactions: TransactionRecord[]): TransactionDateGroup[] {
  const groups: TransactionDateGroup[] = []

  for (const transaction of transactions) {
    const date = new Date(transaction.transactionDate)
    const label = Number.isNaN(date.getTime())
      ? "Unknown date"
      : date.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
    const current = groups[groups.length - 1]
    if (current?.label === label) current.transactions.push(transaction)
    else groups.push({ label, transactions: [transaction] })
  }

  return groups
}

/** Inclusive UTC bounds for a calendar month, as ISO datetimes the API accepts. */
export function monthBounds(year: number, month: number): { from: string; to: string } {
  const from = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0))
  const to = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999))
  return { from: from.toISOString(), to: to.toISOString() }
}

export function pageCount(total: number, limit: number): number {
  if (limit <= 0) return 1
  return Math.max(1, Math.ceil(total / limit))
}
