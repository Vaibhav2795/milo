const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sept",
  "Oct",
  "Nov",
  "Dec",
]

/** Format an ISO datetime as `24 Sept`. */
export function formatTransactionDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`
}

/** Signed display: expense `-₹485`, income `+₹2,57,000`, transfer `₹5,000`. */
export function formatSignedAmount(
  type: "EXPENSE" | "INCOME" | "TRANSFER",
  amount: string,
): string {
  const formatted = formatInr(amount)
  if (type === "INCOME") return `+${formatted}`
  // A real minus sign (U+2212): as wide as the plus, and it doesn't break from the number.
  if (type === "EXPENSE") return `\u2212${formatted}`
  return formatted
}

/** Display a percentage with two decimal places, e.g. 20.33. */
export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return "0.00"
  return value.toFixed(2)
}

/** Format a decimal-string amount as Indian Rupees, e.g. ₹82,450 or ₹2,10,000. */
export function formatInr(amount: string): string {
  const value = Number(amount)
  if (!Number.isFinite(value)) return "₹—"

  const hasFraction = amount.includes(".") && !/\.0+$/.test(amount)
  const fractionDigits = hasFraction ? 2 : 0

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value)
}
