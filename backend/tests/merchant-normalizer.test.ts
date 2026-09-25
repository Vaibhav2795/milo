import { describe, expect, it } from "vitest"

import { normalizeMerchant } from "../src/modules/transaction-input/merchant-normalizer.js"

describe("normalizeMerchant", () => {
  it("returns null for null", () => {
    expect(normalizeMerchant(null)).toBeNull()
  })

  it("returns null for undefined", () => {
    expect(normalizeMerchant(undefined)).toBeNull()
  })

  it("returns null for an empty string", () => {
    expect(normalizeMerchant("   ")).toBeNull()
  })

  it("trims whitespace", () => {
    expect(normalizeMerchant("  Blinkit  ")).toBe("Blinkit")
  })

  it("collapses repeated whitespace before matching an alias", () => {
    expect(normalizeMerchant("Blinkit    Online")).toBe("Blinkit")
  })

  it("maps BINKIT to Blinkit", () => {
    expect(normalizeMerchant("BINKIT")).toBe("Blinkit")
  })

  it("maps BLINKIT INTERNET PVT LTD to Blinkit", () => {
    expect(normalizeMerchant("BLINKIT INTERNET PVT LTD")).toBe("Blinkit")
  })

  it("maps Blinkit Online to Blinkit", () => {
    expect(normalizeMerchant("Blinkit Online")).toBe("Blinkit")
  })

  it("maps SWIGGY*FOOD to Swiggy", () => {
    expect(normalizeMerchant("SWIGGY*FOOD")).toBe("Swiggy")
  })

  it("maps SWIGGY INDIA to Swiggy", () => {
    expect(normalizeMerchant("SWIGGY INDIA")).toBe("Swiggy")
  })

  it("maps UBER INDIA to Uber", () => {
    expect(normalizeMerchant("UBER INDIA")).toBe("Uber")
  })

  it("keeps an unknown merchant recognizable", () => {
    expect(normalizeMerchant("ABC STORE")).toBe("ABC STORE")
  })

  it("keeps Amazon as Amazon", () => {
    expect(normalizeMerchant("Amazon")).toBe("Amazon")
  })

  it("does not collapse Amazon Pay into Amazon", () => {
    expect(normalizeMerchant("Amazon Pay")).toBe("Amazon Pay")
  })

  it("keeps Swiggy Instamart distinct", () => {
    expect(normalizeMerchant("Swiggy Instamart")).toBe("Swiggy Instamart")
  })
})
