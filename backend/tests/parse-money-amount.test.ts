import { describe, expect, it } from "vitest"

import { parseMoneyAmount } from "../src/modules/money/parse-money-amount.js"

describe("parseMoneyAmount", () => {
  it("reads plain, grouped, and shorthand amounts", () => {
    expect(parseMoneyAmount("30000")).toBe("30000")
    expect(parseMoneyAmount(30000)).toBe("30000")
    expect(parseMoneyAmount("₹30,000")).toBe("30000")
    expect(parseMoneyAmount("30,000")).toBe("30000")
    expect(parseMoneyAmount("2,00,000")).toBe("200000")
    expect(parseMoneyAmount("2 lakh")).toBe("200000")
    expect(parseMoneyAmount("2 lakhs")).toBe("200000")
    expect(parseMoneyAmount("2 lac")).toBe("200000")
    expect(parseMoneyAmount("2 lacs")).toBe("200000")
    expect(parseMoneyAmount("2L")).toBe("200000")
    expect(parseMoneyAmount("2 l")).toBe("200000")
    expect(parseMoneyAmount("1 thousand")).toBe("1000")
    expect(parseMoneyAmount("1 thousands")).toBe("1000")
    expect(parseMoneyAmount("10 thousand")).toBe("10000")
    expect(parseMoneyAmount("10k")).toBe("10000")
    expect(parseMoneyAmount("10K")).toBe("10000")
    expect(parseMoneyAmount("2 लाख")).toBe("200000")
    expect(parseMoneyAmount("2 लाख रुपये")).toBe("200000")
    expect(parseMoneyAmount("2 लाख का")).toBe("200000")
  })
})
