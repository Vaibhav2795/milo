const FALLBACK_TIMEZONE = "Asia/Kolkata"

function parts(date: Date, timeZone: string) {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "long",
  }).formatToParts(date)
  const value = (type: string) => formatted.find((part) => part.type === type)?.value ?? ""
  return {
    year: Number(value("year")),
    month: Number(value("month")),
    day: Number(value("day")),
    weekday: value("weekday"),
  }
}

function dayKey(year: number, month: number, day: number): number {
  return Date.UTC(year, month - 1, day)
}

/** Calendar date in the preference timezone, as `YYYY-MM-DD`. */
export function isoToDateInput(iso: string, timeZone = FALLBACK_TIMEZONE): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const { year, month, day } = parts(date, timeZone)
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${year}-${pad(month)}-${pad(day)}`
}

/** ISO datetime for a date input, using noon UTC so the calendar day stays stable. */
export function dateInputToIso(value: string): string {
  return new Date(`${value}T12:00:00.000Z`).toISOString()
}

/**
 * Today, Tomorrow, a weekday inside the current week, or `1 Oct 2026`.
 * The preference timezone is passed to Intl. No offset math.
 */
export function formatScheduleDate(iso: string, timeZone = FALLBACK_TIMEZONE): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""

  const zone = timeZone || FALLBACK_TIMEZONE
  const target = parts(date, zone)
  const today = parts(new Date(), zone)
  const targetKey = dayKey(target.year, target.month, target.day)
  const todayKey = dayKey(today.year, today.month, today.day)
  const dayMs = 24 * 60 * 60 * 1000

  if (targetKey === todayKey) return "Today"
  if (targetKey === todayKey + dayMs) return "Tomorrow"

  const todayWeekday = new Date(todayKey).getUTCDay()
  const weekStart = todayKey - todayWeekday * dayMs
  if (targetKey >= weekStart && targetKey < weekStart + 7 * dayMs) return target.weekday

  return new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date)
}
