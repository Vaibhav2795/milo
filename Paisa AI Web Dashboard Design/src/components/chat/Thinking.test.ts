import { describe, expect, it } from "vitest"
import { looksLikeEntry } from "./Thinking"

describe("thinking ghost", () => {
  it("expects a saved row for entries and a reply for questions", () => {
    expect(looksLikeEntry("450 swiggy")).toBe(true)
    expect(looksLikeEntry("kal swiggy wale ko 500 diye the")).toBe(true)
    expect(looksLikeEntry("how much did I spend on 5 dec?")).toBe(false)
    expect(looksLikeEntry("show my budgets")).toBe(false)
  })
})
