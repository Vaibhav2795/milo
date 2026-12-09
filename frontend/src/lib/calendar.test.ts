import { describe, expect, it } from "vitest"
import { addDays, addMonths, longLabel, monthGrid, parseDay, todayKey, within } from "./calendar"

describe("calendar", () => {
  it("lays a month out as six Sunday-first weeks", () => {
    const grid = monthGrid(2026, 11) // December 2026 starts on a Tuesday
    expect(grid).toHaveLength(42)
    expect(grid[0]).toEqual({ key: "2026-11-29", inMonth: false })
    expect(grid[2]).toEqual({ key: "2026-12-01", inMonth: true })
    expect(grid.at(-1)).toEqual({ key: "2027-01-09", inMonth: false })
  })

  it("moves by days and months across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01")
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28")
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28")
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29")
    expect(addMonths("2026-12-09", -12)).toBe("2025-12-09")
  })

  it("reads plain days without time-zone slips, and refuses junk", () => {
    expect(parseDay("2026-12-09")).toEqual({ year: 2026, month: 11, day: 9 })
    expect(parseDay("")).toBeNull()
    expect(todayKey(new Date(2026, 11, 9, 23, 59))).toBe("2026-12-09")
    expect(longLabel("2026-12-09")).toBe("Wed, 9 Dec, 2026")
  })

  it("keeps picks inside the allowed range", () => {
    expect(within("2026-12-09", "2026-12-09")).toBe(true)
    expect(within("2026-12-08", "2026-12-09")).toBe(false)
    expect(within("2027-01-01", undefined, "2026-12-31")).toBe(false)
  })
})
