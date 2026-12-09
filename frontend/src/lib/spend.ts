/**
 * AI spend is tiny per call (fractions of a paisa) and large in total, so the
 * precision follows the size: ₹1,234 · ₹12.50 · ₹0.026.
 */
function money(value: number, symbol: string, locale: string): string {
  if (value === 0) return `${symbol}0`
  const abs = Math.abs(value)
  if (abs >= 100) return `${symbol}${Math.round(value).toLocaleString(locale)}`
  if (abs >= 1) return `${symbol}${value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  return `${symbol}${Number(value.toPrecision(2))}`
}

export function inr(usd: number, rate: number): string {
  return money(usd * rate, "₹", "en-IN")
}

export function usd(value: number): string {
  return money(value, "$", "en-US")
}

/** 1,284 · 12.9K · 4.2M */
export function compactCount(value: number): string {
  return new Intl.NumberFormat("en-IN", { notation: value >= 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(value)
}
