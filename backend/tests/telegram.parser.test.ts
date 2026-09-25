import { describe, expect, it } from "vitest"

import { parseCommand } from "../src/modules/telegram/telegram.parser.js"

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
