import type { RecurringFrequency } from "../../generated/prisma/client.js"

export function calculateNextRunDate(
  currentDate: Date,
  frequency: RecurringFrequency,
): Date {
  if (Number.isNaN(currentDate.getTime())) {
    throw new Error("Invalid date")
  }

  const next = new Date(currentDate.getTime())

  switch (frequency) {
    case "DAILY":
      next.setUTCDate(next.getUTCDate() + 1)
      return next
    case "WEEKLY":
      next.setUTCDate(next.getUTCDate() + 7)
      return next
    case "MONTHLY":
      return addUtcMonths(next, 1)
    case "YEARLY":
      return addUtcMonths(next, 12)
  }
}

function addUtcMonths(date: Date, months: number): Date {
  const day = date.getUTCDate()

  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + months)

  const lastDay = daysInUtcMonth(date.getUTCFullYear(), date.getUTCMonth())

  date.setUTCDate(Math.min(day, lastDay))

  return date
}

function daysInUtcMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
}
