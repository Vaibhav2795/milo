import { describe, expect, it } from "vitest"

import type { RecurringFrequency } from "../src/generated/prisma/client.js"
import { calculateNextRunDate } from "../src/modules/recurring-transactions/recurring-transaction.schedule.js"

function utc(
  year: number,
  month: number,
  day: number,
  hours = 10,
  minutes = 30,
  seconds = 15,
  milliseconds = 250,
) {
  return new Date(Date.UTC(year, month - 1, day, hours, minutes, seconds, milliseconds))
}

function expectUtc(
  actual: Date,
  year: number,
  month: number,
  day: number,
  hours = 10,
  minutes = 30,
  seconds = 15,
  milliseconds = 250,
) {
  expect(actual.toISOString()).toBe(
    utc(year, month, day, hours, minutes, seconds, milliseconds).toISOString(),
  )
}

describe("calculateNextRunDate", () => {
  describe("daily", () => {
    it("adds one day", () => {
      expectUtc(calculateNextRunDate(utc(2026, 9, 24), "DAILY"), 2026, 9, 25)
    })

    it("crosses a month boundary", () => {
      expectUtc(calculateNextRunDate(utc(2026, 9, 30), "DAILY"), 2026, 10, 1)
    })

    it("crosses a year boundary", () => {
      expectUtc(calculateNextRunDate(utc(2026, 12, 31), "DAILY"), 2027, 1, 1)
    })
  })

  describe("weekly", () => {
    it("adds one week", () => {
      expectUtc(calculateNextRunDate(utc(2026, 9, 24), "WEEKLY"), 2026, 10, 1)
    })

    it("crosses a month boundary", () => {
      expectUtc(calculateNextRunDate(utc(2026, 9, 28), "WEEKLY"), 2026, 10, 5)
    })

    it("crosses a year boundary", () => {
      expectUtc(calculateNextRunDate(utc(2026, 12, 29), "WEEKLY"), 2027, 1, 5)
    })
  })

  describe("monthly", () => {
    it("adds one month", () => {
      expectUtc(calculateNextRunDate(utc(2026, 9, 24), "MONTHLY"), 2026, 10, 24)
    })

    it("clamps January 31 to February 28", () => {
      expectUtc(calculateNextRunDate(utc(2026, 1, 31), "MONTHLY"), 2026, 2, 28)
    })

    it("clamps January 31 to February 29 in a leap year", () => {
      expectUtc(calculateNextRunDate(utc(2028, 1, 31), "MONTHLY"), 2028, 2, 29)
    })

    it("clamps March 31 to April 30", () => {
      expectUtc(calculateNextRunDate(utc(2026, 3, 31), "MONTHLY"), 2026, 4, 30)
    })

    it("clamps May 31 to June 30", () => {
      expectUtc(calculateNextRunDate(utc(2026, 5, 31), "MONTHLY"), 2026, 6, 30)
    })

    it("moves December 31 to January 31", () => {
      expectUtc(calculateNextRunDate(utc(2026, 12, 31), "MONTHLY"), 2027, 1, 31)
    })
  })

  describe("yearly", () => {
    it("adds one year", () => {
      expectUtc(calculateNextRunDate(utc(2026, 9, 24), "YEARLY"), 2027, 9, 24)
    })

    it("crosses from December into the next year", () => {
      expectUtc(calculateNextRunDate(utc(2026, 12, 31), "YEARLY"), 2027, 12, 31)
    })

    it("clamps February 29 to February 28 in the next year", () => {
      expectUtc(calculateNextRunDate(utc(2028, 2, 29), "YEARLY"), 2029, 2, 28)
    })
  })

  it("preserves the time of day", () => {
    const next = calculateNextRunDate(utc(2026, 9, 24, 10, 30, 15, 250), "MONTHLY")

    expect(next.getUTCHours()).toBe(10)
    expect(next.getUTCMinutes()).toBe(30)
    expect(next.getUTCSeconds()).toBe(15)
    expect(next.getUTCMilliseconds()).toBe(250)
  })

  it("does not mutate the input date", () => {
    const original = utc(2026, 9, 24)
    const snapshot = original.getTime()

    const next = calculateNextRunDate(original, "DAILY")

    expect(original.getTime()).toBe(snapshot)
    expect(next).not.toBe(original)
    expect(next.getTime()).not.toBe(snapshot)
  })

  it("rejects an invalid date", () => {
    expect(() => calculateNextRunDate(new Date("not-a-date"), "DAILY")).toThrow(
      "Invalid date",
    )
  })

  it.each(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"] as RecurringFrequency[])(
    "accepts %s",
    (frequency) => {
      expect(calculateNextRunDate(utc(2026, 9, 24), frequency)).toBeInstanceOf(Date)
    },
  )
})
