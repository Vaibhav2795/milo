/**
 * Plain-date helpers for the date picker. Dates are "YYYY-MM-DD" strings, read
 * as calendar days (no time, no time zone), so a day never slips by one.
 */

export type Day = { year: number; month: number; day: number }

export function parseDay(value: string): Day | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return null
  const day = { year: Number(match[1]), month: Number(match[2]) - 1, day: Number(match[3]) }
  return Number.isNaN(new Date(day.year, day.month, day.day).getTime()) ? null : day
}

export function toKey(day: Day): string {
  const date = new Date(day.year, day.month, day.day)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

export function todayKey(now = new Date()): string {
  return toKey({ year: now.getFullYear(), month: now.getMonth(), day: now.getDate() })
}

/** A day `count` days away (negative goes back), across months and years. */
export function addDays(key: string, count: number): string {
  const day = parseDay(key)!
  return toKey({ ...day, day: day.day + count })
}

/** The same day in another month, kept inside it: 31 Jan + 1 month is 28 or 29 Feb. */
export function addMonths(key: string, count: number): string {
  const day = parseDay(key)!
  const first = new Date(day.year, day.month + count, 1)
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return toKey({ year: first.getFullYear(), month: first.getMonth(), day: Math.min(day.day, last) })
}

/** Six weeks of days for a month's page, Sunday first, so the grid never changes height. */
export function monthGrid(year: number, month: number): { key: string; inMonth: boolean }[] {
  const firstWeekday = new Date(year, month, 1).getDay()
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(year, month, 1 - firstWeekday + index)
    return { key: toKey({ year: date.getFullYear(), month: date.getMonth(), day: date.getDate() }), inMonth: date.getMonth() === month }
  })
}

/** Keys compare as text because they're zero-padded. */
export function within(key: string, min?: string, max?: string): boolean {
  return (!min || key >= min) && (!max || key <= max)
}

/** "Wed, 9 Dec 2026", as the sheets show dates. */
export function longLabel(key: string): string {
  const day = parseDay(key)
  if (!day) return ""
  return new Date(day.year, day.month, day.day).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
}

/** "December 2026" */
export function monthLabel(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" })
}

/** "Wednesday, 9 December 2026", for screen readers. */
export function spokenLabel(key: string): string {
  const day = parseDay(key)!
  return new Date(day.year, day.month, day.day).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
}
