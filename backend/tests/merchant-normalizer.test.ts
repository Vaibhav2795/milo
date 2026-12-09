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

  it("keeps an unknown merchant recognizable, in Title Case with its initials", () => {
    expect(normalizeMerchant("ABC STORE")).toBe("ABC Store")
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

  describe("names as banks print them", () => {
    it.each([
      ["BLINKMERCEPVTLTD", "Blinkit"],
      ["RAZ*BUNDL TECHNOLOGIES", "Swiggy"],
      ["KIRANAKART TECHNOLOGIES PRIVATE LIMITED", "Zepto"],
      ["AVENUE SUPERMARTS LTD", "DMart"],
      ["UPI-ZOMATO LIMITED", "Zomato"],
      ["JUBILANT FOODWORKS LTD", "Domino's"],
      ["ANI TECHNOLOGIES PVT LTD", "Ola"],
      ["PAYU*MYNTRA DESIGNS", "Myntra"],
      ["swiggy@icici", "Swiggy"],
      ["APPLE.COM/BILL", "Apple"],
    ])("knows %s is %s", (raw, name) => {
      expect(normalizeMerchant(raw)).toBe(name)
    })

    it("tidies names it doesn't know, keeping their words", () => {
      expect(normalizeMerchant("ONLY WHATS NEEDED")).toBe("Only Whats Needed")
      expect(normalizeMerchant("SHARMA GENERAL STORE PVT LTD")).toBe("Sharma General Store")
      expect(normalizeMerchant("CAFE COFFEE DAY")).toBe("Cafe Coffee Day")
      expect(normalizeMerchant("THE BOMBAY CANTEEN")).toBe("The Bombay Canteen")
      expect(normalizeMerchant("rahul.sharma@okaxis")).toBe("Rahul Sharma")
      expect(normalizeMerchant("SHARMA STORES 634512345678")).toBe("Sharma Stores")
    })

    it("leaves alone what it can't improve", () => {
      expect(normalizeMerchant("KFC")).toBe("KFC")
      expect(normalizeMerchant("iPhone Store")).toBe("iPhone Store")
      expect(normalizeMerchant("Air India")).toBe("Air India")
      expect(normalizeMerchant("CHROMA PAINTS")).toBe("Chroma Paints")
      expect(normalizeMerchant("9876543210@ybl")).toBe("9876543210@ybl")
      expect(normalizeMerchant("Limited")).toBe("Limited")
      expect(normalizeMerchant("SIP")).toBe("SIP")
    })

    it("keeps the brand's product when there's more to the name than company filler", () => {
      expect(normalizeMerchant("Airtel WiFi")).toBe("Airtel WiFi")
      expect(normalizeMerchant("airtel wifi")).toBe("Airtel Wifi")
      expect(normalizeMerchant("AIRTEL PAYMENTS BANK")).toBe("Airtel Payments Bank")
      expect(normalizeMerchant("ZEPTO MARKETPLACE PVT LTD")).toBe("Zepto")
    })
  })
})
