import { describe, expect, it } from "vitest"

import {
  classifyTransaction,
  inferCategorySlug,
} from "../src/modules/categories/category.inference.js"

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
    expect(inferCategorySlug("acme widgets")).toBe("other")
    expect(inferCategorySlug(null)).toBe("other")
    expect(inferCategorySlug("")).toBe("other")
  })

  it.each([
    ["Blinkit", "groceries"],
    ["Zepto vegetables", "groceries"],
    ["Swiggy Instamart", "groceries"],
    ["More", "groceries"],
    ["general store", "groceries"],
    ["Domino's", "food"],
    ["Pizza Hut", "food"],
    ["biryani", "food"],
    ["Rapido", "transport"],
    ["IRCTC", "transport"],
    ["FASTag", "transport"],
    ["IndianOil", "fuel"],
    ["Shell", "fuel"],
    ["petrol pump", "fuel"],
    ["BESCOM", "bills"],
    ["Airtel wifi", "bills"],
    ["Vi prepaid", "bills"],
    ["HP Gas", "bills"],
    ["Myntra", "shopping"],
    ["Nykaa", "shopping"],
    ["Amazon Prime", "entertainment"],
    ["BookMyShow", "entertainment"],
    ["Netflix subscription", "entertainment"],
    ["mummy", "family"],
    ["bahan", "family"],
    ["Apollo pharmacy", "healthcare"],
    ["PharmEasy", "healthcare"],
    ["Cult.fit", "fitness"],
    ["gym membership", "fitness"],
    ["MakeMyTrip", "travel"],
    ["IndiGo flight", "travel"],
    ["credit card", "finance"],
    ["cash withdrawal", "finance"],
    ["ATM", "finance"],
    ["UPI", "finance"],
    ["HDFC loan EMI", "emi"],
    ["Zerodha", "investment"],
    ["Groww SIP", "investment"],
    ["Paytm Money", "investment"],
    ["salary", "salary"],
    ["salary credit", "salary"],
    ["rent received", "salary"],
    ["cashback", "salary"],
    ["house rent", "rent"],
    ["Udemy course", "education"],
    ["income tax", "government"],
    ["GST challan", "government"],
    ["pet food", "pets"],
    ["salon", "personal-care"],
    ["Urban Company electrician", "home-services"],
    ["donation", "gifts"],
    ["GitHub", "software"],
    ["Cursor subscription", "software"],
    ["WeWork", "work"],
    ["UPI transfer to mom", "transfers"],
    ["PhonePe", "transfers"],
    ["NEFT", "transfers"],
    ["Maruti car service", "vehicle"],
    ["miscellaneous", "other"],
  ])("maps %s to %s", (merchant, slug) => {
    expect(inferCategorySlug(merchant)).toBe(slug)
  })

  it.each([
    ["IRCTC", "transport"],
    ["IRCTC hotel", "transport"],
    ["SIP", "investment"],
    ["Groww SIP", "investment"],
    ["insurance", "finance"],
    ["LIC insurance", "finance"],
    ["Urban Company", "home-services"],
    ["Urban Company salon", "home-services"],
    ["Nykaa", "shopping"],
    ["Nykaa cosmetics", "shopping"],
    ["ATM", "finance"],
    ["ATM cash", "finance"],
    ["Paytm", "transfers"],
    ["Paytm Money", "investment"],
    ["PhonePe", "transfers"],
    ["Google Pay", "transfers"],
    ["GPay", "transfers"],
    ["  google   pay  ", "transfers"],
    ["reimbursement", "salary"],
    ["travel reimbursement", "work"],
    ["hostel", "travel"],
    ["maintenance", "rent"],
    ["maintenance fee", "rent"],
    ["AC service", "home-services"],
  ])("resolves ambiguous %s to %s", (merchant, slug) => {
    expect(inferCategorySlug(merchant)).toBe(slug)
  })

  it.each([
    ["INCOME", "Swiggy", "food"],
    ["INCOME", "IRCTC", "transport"],
    ["INCOME", "salary", "salary"],
    ["TRANSFER", "Zerodha", "investment"],
    ["TRANSFER", "mom", "family"],
    ["TRANSFER", "insurance", "finance"],
    ["TRANSFER", "Paytm", "transfers"],
    ["EXPENSE", "salary", "salary"],
    ["EXPENSE", "Paytm Money", "investment"],
    ["EXPENSE", "Urban Company", "home-services"],
  ] as const)(
    "keeps %s when the merchant maps to %s",
    (type, merchant, category) => {
      expect(classifyTransaction({ type, merchant })).toEqual({ type, category })
    },
  )

  it("does not match a keyword inside an unrelated word", () => {
    expect(inferCategorySlug("Momo")).toBe("other")
    expect(inferCategorySlug("moreover")).toBe("other")
    expect(inferCategorySlug("carpet")).toBe("other")
    expect(inferCategorySlug("culture")).toBe("other")
    expect(inferCategorySlug("coincidence")).toBe("other")
    expect(inferCategorySlug("Vijay Sales")).toBe("shopping")
    expect(inferCategorySlug("business expense")).toBe("work")
  })
})
