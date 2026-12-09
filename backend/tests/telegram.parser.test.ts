import { describe, expect, it } from "vitest"

import { parseCommand, parseLinkCommand } from "../src/modules/telegram/telegram.parser.js"

describe("parseCommand", () => {
  it("parses /start", () => {
    expect(parseCommand("/start")).toEqual({ type: "START" })
  })

  it("parses /expense 450 Swiggy", () => {
    expect(parseCommand("/expense 450 Swiggy")).toEqual({
      type: "EXPENSE",
      amount: "450",
      merchant: "Swiggy",
    })
  })

  it("parses /income 210000 Salary", () => {
    expect(parseCommand("/income 210000 Salary")).toEqual({
      type: "INCOME",
      amount: "210000",
      merchant: "Salary",
    })
  })

  it("parses /transfer 10000 Mom", () => {
    expect(parseCommand("/transfer 10000 Mom")).toEqual({
      type: "TRANSFER",
      amount: "10000",
      merchant: "Mom",
    })
  })

  it("parses /summary", () => {
    expect(parseCommand("/summary")).toEqual({ type: "SUMMARY" })
  })

  it("parses /transactions", () => {
    expect(parseCommand("/transactions")).toEqual({ type: "TRANSACTIONS" })
  })

  it("parses /insights", () => {
    expect(parseCommand("/insights")).toEqual({ type: "INSIGHTS" })
  })

  it("parses goal commands without calling the model", () => {
    expect(parseCommand("/goals")).toEqual({ type: "GOALS" })
    expect(parseCommand("/goal Bike")).toEqual({ type: "GOAL", mode: "show", name: "Bike" })
    expect(parseCommand("/goal progress Bike")).toEqual({ type: "GOAL", mode: "progress", name: "Bike" })
    expect(parseCommand("/goal contributions Bike")).toEqual({ type: "GOAL", mode: "contributions", name: "Bike" })
    expect(parseCommand("/goal")).toEqual({ type: "GOAL", mode: "show", name: null })
  })

  it("returns UNKNOWN for an invalid command", () => {
    expect(parseCommand("/hello")).toEqual({ type: "UNKNOWN" })
  })

  it("returns UNKNOWN for a negative amount", () => {
    expect(parseCommand("/expense -450 Swiggy")).toEqual({ type: "UNKNOWN" })
  })

  it("returns UNKNOWN when merchant is missing", () => {
    expect(parseCommand("/expense 450")).toEqual({ type: "UNKNOWN" })
  })

  it("parses a zero amount as EXPENSE (schema must reject later)", () => {
    expect(parseCommand("/expense 0 Swiggy")).toEqual({
      type: "EXPENSE",
      amount: "0",
      merchant: "Swiggy",
    })
  })
})

describe("parseLinkCommand", () => {
  it("reads the one-time token and accepts the bot suffix", () => {
    expect(parseLinkCommand("/link abc123")).toEqual({ kind: "token", token: "abc123" })
    expect(parseLinkCommand("/link@milo_bot abc123")).toEqual({ kind: "token", token: "abc123" })
  })

  it("rejects a link command without a token", () => {
    expect(parseLinkCommand("/link")).toEqual({ kind: "invalid" })
    expect(parseLinkCommand("/link   ")).toEqual({ kind: "invalid" })
  })

  it("ignores messages that are not link commands", () => {
    expect(parseLinkCommand("/expense 450 Swiggy")).toBeNull()
    expect(parseLinkCommand("I spent 450")).toBeNull()
  })
})
