import { describe, expect, it } from "vitest"

import { isRepeat, type RepeatCheck } from "../src/modules/assistant/deps.js"

const check = (over: Partial<RepeatCheck> = {}): RepeatCheck => ({
  type: "EXPENSE",
  amount: "1179",
  merchant: "Airtel",
  rawInput: "we've received Rs. 1179 against your Airtel Wi-Fi",
  date: new Date(),
  days: 1,
  ...over,
})

describe("isRepeat", () => {
  it("matches the same payee, even written longer", () => {
    expect(isRepeat({ merchant: "Airtel Wi-Fi", rawInput: "something else" }, check())).toBe(true)
  })

  it("matches the same text, whatever the spacing", () => {
    expect(isRepeat({ merchant: null, rawInput: "We've received  Rs.1179 against your Airtel Wi-Fi!" }, check())).toBe(true)
  })

  it("doesn't match a different payee or a too-short name", () => {
    expect(isRepeat({ merchant: "Jio", rawInput: "x" }, check())).toBe(false)
    expect(isRepeat({ merchant: "Ai", rawInput: "x" }, check({ merchant: "Ai" }))).toBe(false)
  })

  it("only compares text when asked to", () => {
    expect(isRepeat({ merchant: "Airtel", rawInput: "airtel 1179" }, check({ sameTextOnly: true }))).toBe(false)
  })
})
