import { describe, expect, it } from "vitest"

import { inferCategorySlug } from "../src/modules/categories/category.inference.js"

describe("inferCategorySlug", () => {
  it("maps Swiggy to Food", () => {
    expect(inferCategorySlug("Swiggy")).toBe("food")
  })

  it("maps Zomato to Food", () => {
    expect(inferCategorySlug("Zomato")).toBe("food")
  })

  it("maps electricity to Bills", () => {
    expect(inferCategorySlug("electricity")).toBe("bills")
  })

  it("maps petrol to Fuel", () => {
    expect(inferCategorySlug("petrol")).toBe("fuel")
  })

  it("maps Uber to Transport", () => {
    expect(inferCategorySlug("Uber")).toBe("transport")
  })

  it("maps Netflix to Entertainment", () => {
    expect(inferCategorySlug("Netflix")).toBe("entertainment")
  })

  it("maps an unknown merchant to Other", () => {
    expect(inferCategorySlug("unknown merchant")).toBe("other")
  })

  it("maps food merchants", () => {
    expect(inferCategorySlug("restaurant")).toBe("food")
    expect(inferCategorySlug("food court")).toBe("food")
  })

  it("maps bills merchants", () => {
    expect(inferCategorySlug("home wifi")).toBe("bills")
    expect(inferCategorySlug("internet bill")).toBe("bills")
    expect(inferCategorySlug("water")).toBe("bills")
  })

  it("maps fuel merchants", () => {
    expect(inferCategorySlug("petrol pump")).toBe("fuel")
    expect(inferCategorySlug("fuel")).toBe("fuel")
  })

  it("maps transport merchants", () => {
    expect(inferCategorySlug("Ola")).toBe("transport")
    expect(inferCategorySlug("metro")).toBe("transport")
    expect(inferCategorySlug("bus ticket")).toBe("transport")
  })

  it("maps entertainment merchants", () => {
    expect(inferCategorySlug("Prime")).toBe("entertainment")
    expect(inferCategorySlug("Spotify")).toBe("entertainment")
  })

  it("maps shopping merchants", () => {
    expect(inferCategorySlug("Amazon")).toBe("shopping")
    expect(inferCategorySlug("Flipkart")).toBe("shopping")
  })

  it("maps family merchants to Family", () => {
    expect(inferCategorySlug("mom")).toBe("family")
    expect(inferCategorySlug("Mom")).toBe("family")
    expect(inferCategorySlug("mother")).toBe("family")
    expect(inferCategorySlug("dad")).toBe("family")
    expect(inferCategorySlug("father")).toBe("family")
    expect(inferCategorySlug("parents")).toBe("family")
    expect(inferCategorySlug("brother")).toBe("family")
    expect(inferCategorySlug("sister")).toBe("family")
  })

  it("falls back to other when there is no match", () => {
    expect(inferCategorySlug("salary")).toBe("other")
    expect(inferCategorySlug(null)).toBe("other")
    expect(inferCategorySlug("")).toBe("other")
  })
})
