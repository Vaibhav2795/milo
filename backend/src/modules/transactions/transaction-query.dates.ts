export type QueryDateRange = {
  dateFrom?: Date
  dateTo?: Date
}

const RELATIVE = new Set([
  "today",
  "yesterday",
  "this_month",
  "last_month",
  "last_7_days",
  "this_week",
])

export function resolveQueryDates(input: {
  dateFrom?: string | null
  dateTo?: string | null
  timeZone: string
  now: Date
}): QueryDateRange {
  const dateFrom = input.dateFrom?.trim().toLowerCase() || null
  const dateTo = input.dateTo?.trim().toLowerCase() || null

  if (!dateFrom && !dateTo) {
    return {}
  }

  const timeZone = input.timeZone || "Asia/Kolkata"

  if (dateFrom && RELATIVE.has(dateFrom)) {
    return relativeRange(dateFrom, timeZone, input.now)
  }

  if (dateFrom && /^\d{4}-\d{2}$/.test(dateFrom) && !dateTo) {
    const [year, month] = dateFrom.split("-").map(Number)
    if (!year || !month) {
      throw new Error("Invalid date")
    }
    return monthRange(year, month, timeZone)
  }

  return {
    ...(dateFrom && { dateFrom: calendarBound(dateFrom, "start", timeZone) }),
    ...(dateTo && { dateTo: calendarBound(dateTo, "end", timeZone) }),
  }
}

function relativeRange(token: string, timeZone: string, now: Date): QueryDateRange {
  const today = calendarDate(now, timeZone)

  if (token === "today") {
    return dayRange(today, timeZone)
  }

  if (token === "yesterday") {
    return dayRange(addDays(today, -1), timeZone)
  }

  if (token === "this_month") {
    return monthRange(today.year, today.month, timeZone)
  }

  if (token === "last_month") {
    const month = today.month === 1 ? 12 : today.month - 1
    const year = today.month === 1 ? today.year - 1 : today.year
    return monthRange(year, month, timeZone)
  }

  if (token === "last_7_days") {
    return {
      dateFrom: startOfDay(addDays(today, -6), timeZone),
      dateTo: endOfDay(today, timeZone),
    }
  }

  const mondayOffset = (weekday(today) + 6) % 7
  const start = addDays(today, -mondayOffset)

  return {
    dateFrom: startOfDay(start, timeZone),
    dateTo: endOfDay(addDays(start, 6), timeZone),
  }
}

function dayRange(date: CalendarDate, timeZone: string): QueryDateRange {
  return {
    dateFrom: startOfDay(date, timeZone),
    dateTo: endOfDay(date, timeZone),
  }
}

function monthRange(year: number, month: number, timeZone: string): QueryDateRange {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()

  return {
    dateFrom: startOfDay({ year, month, day: 1 }, timeZone),
    dateTo: endOfDay({ year, month, day: last }, timeZone),
  }
}

function calendarBound(
  value: string,
  edge: "start" | "end",
  timeZone: string,
): Date {
  const month = /^(\d{4})-(\d{2})$/.exec(value)
  if (month?.[1] && month[2]) {
    const year = Number(month[1])
    const monthNumber = Number(month[2])
    const range = monthRange(year, monthNumber, timeZone)
    const bound = edge === "start" ? range.dateFrom : range.dateTo
    if (!bound) {
      throw new Error("Invalid date")
    }
    return bound
  }

  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!day?.[1] || !day[2] || !day[3]) {
    throw new Error("Invalid date")
  }

  const date = {
    year: Number(day[1]),
    month: Number(day[2]),
    day: Number(day[3]),
  }

  return edge === "start" ? startOfDay(date, timeZone) : endOfDay(date, timeZone)
}

type CalendarDate = { year: number; month: number; day: number }

function calendarDate(date: Date, timeZone: string): CalendarDate {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)

  const year = Number(parts.find((part) => part.type === "year")?.value)
  const month = Number(parts.find((part) => part.type === "month")?.value)
  const day = Number(parts.find((part) => part.type === "day")?.value)

  if (!year || !month || !day) {
    throw new Error("Invalid date")
  }

  return { year, month, day }
}

function addDays(date: CalendarDate, days: number): CalendarDate {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + days))

  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  }
}

function weekday(date: CalendarDate): number {
  return new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay()
}

function startOfDay(date: CalendarDate, timeZone: string): Date {
  return zonedTime(date, 0, 0, 0, 0, timeZone)
}

function endOfDay(date: CalendarDate, timeZone: string): Date {
  return new Date(startOfDay(addDays(date, 1), timeZone).getTime() - 1)
}

function zonedTime(
  date: CalendarDate,
  hour: number,
  minute: number,
  second: number,
  millisecond: number,
  timeZone: string,
): Date {
  const utcGuess = Date.UTC(
    date.year,
    date.month - 1,
    date.day,
    hour,
    minute,
    second,
    millisecond,
  )
  const offset = timeZoneOffset(new Date(utcGuess), timeZone)
  const instant = new Date(utcGuess - offset)
  const corrected = timeZoneOffset(instant, timeZone)

  if (corrected !== offset) {
    return new Date(utcGuess - corrected)
  }

  return instant
}

function timeZoneOffset(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date)

  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value)
  const asUtc = Date.UTC(
    value("year"),
    value("month") - 1,
    value("day"),
    value("hour"),
    value("minute"),
    value("second"),
  )

  return asUtc - date.getTime()
}
