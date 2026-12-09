import { describe, expect, it } from "vitest"
import { parseSlash } from "../src/modules/assistant/slash.js"
import { replies } from "../src/modules/assistant/replies.js"

describe("slash commands", () => {
  it("reads lists, periods and filters", () => {
    expect(parseSlash("/goals")).toEqual({ kind: "topic", topic: "goals" })
    expect(parseSlash("/subscriptions")).toEqual({ kind: "topic", topic: "recurring" })
    expect(parseSlash("/subscriptions  which costs most?")).toEqual({ kind: "topic", topic: "recurring", query: "which costs most?" })
    expect(parseSlash("/expenses")).toEqual({ kind: "transactions", type: "EXPENSE", period: "this_month", filter: null })
    expect(parseSlash("/expenses food last month")).toEqual({ kind: "transactions", type: "EXPENSE", period: "last_month", filter: "food" })
    expect(parseSlash("/expenses this week swiggy")).toEqual({ kind: "transactions", type: "EXPENSE", period: "this_week", filter: "swiggy" })
    expect(parseSlash("/Income  Last Month")).toEqual({ kind: "transactions", type: "INCOME", period: "last_month", filter: null })
    expect(parseSlash("/transactions")).toEqual({ kind: "transactions", type: null, period: null, filter: null })
    expect(parseSlash("/help")).toEqual({ kind: "help" })
    expect(parseSlash("/constructor")).toEqual({ kind: "unknown", name: "constructor" })
  })

  it("adds with an amount, the name optional, amounts as people type them", () => {
    expect(parseSlash("/income 120000")).toEqual({ kind: "add", type: "INCOME", amount: "120000", name: null })
    expect(parseSlash("/income 1,20,000 Salary")).toEqual({ kind: "add", type: "INCOME", amount: "120000", name: "Salary" })
    expect(parseSlash("/expense 450 Swiggy")).toEqual({ kind: "add", type: "EXPENSE", amount: "450", name: "Swiggy" })
    expect(parseSlash("/expenses 120k rent")).toEqual({ kind: "add", type: "EXPENSE", amount: "120000", name: "rent" })
    expect(parseSlash("/income 1.2L")).toEqual({ kind: "add", type: "INCOME", amount: "120000", name: null })
    expect(parseSlash("/transfer ₹5000 Mom")).toEqual({ kind: "add", type: "TRANSFER", amount: "5000", name: "Mom" })
    expect(parseSlash("/transfer")).toEqual({ kind: "add", type: "TRANSFER", amount: null, name: null })
    // Without an amount they still list.
    expect(parseSlash("/income last month")).toMatchObject({ kind: "transactions", type: "INCOME", period: "last_month" })
    expect(parseSlash("/expense")).toMatchObject({ kind: "transactions", type: "EXPENSE", period: "this_month" })
  })

  it("leaves Telegram's commands to the old parser, and ignores plain text", () => {
    for (const text of ["/start", "/goal bike", "/link abc"]) expect(parseSlash(text)).toBeNull()
    expect(parseSlash("450 swiggy")).toBeNull()
    expect(parseSlash("50/50 split")).toBeNull()
  })

  it("says how many, of what, and when", () => {
    expect(replies.transactionsLine("ENGLISH", { total: 12, shown: 10, type: "EXPENSE", period: "this_month" })).toBe(
      "12 expenses this month. Showing the latest 10.",
    )
    expect(replies.transactionsLine("HINGLISH", { total: 1, shown: 1, type: "EXPENSE", period: "last_month" })).toBe("Pichhle mahine 1 kharcha.")
    expect(replies.transactionsLine("ENGLISH", { total: 9, shown: 9, type: "EXPENSE", period: "this_month", filter: "Food" })).toBe(
      "9 Food expenses this month.",
    )
    expect(replies.transactionsLine("HINDI", { total: 3, shown: 3, type: "INCOME", period: "today" })).toBe("आज 3 आमदनी।")
  })
})
