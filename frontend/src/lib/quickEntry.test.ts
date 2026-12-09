import { describe, expect, it } from "vitest"
import { instantEntry, quickEntry } from "./quickEntry"

describe("quickEntry", () => {
  it("reads the one-liners Milo saves without the AI", () => {
    expect(quickEntry("450 swiggy")).toEqual({ type: "EXPENSE", amount: "450", merchant: "Swiggy", day: null })
    expect(quickEntry("spent 1,200 on petrol yesterday")).toEqual({ type: "EXPENSE", amount: "1200", merchant: "Petrol", day: "yesterday" })
    expect(quickEntry("swiggy pe 500")).toMatchObject({ amount: "500", merchant: "Swiggy" })
    expect(quickEntry("got 50k from salary")).toMatchObject({ type: "INCOME", amount: "50000", merchant: "Salary" })
    expect(quickEntry("sent 10000 to mom")).toMatchObject({ type: "TRANSFER", merchant: "Mom" })
    expect(quickEntry("salary 80000")).toMatchObject({ type: "INCOME" })
  })

  it("leaves questions, commands and longer sentences to the server", () => {
    expect(quickEntry("how much on swiggy?")).toBeNull()
    expect(quickEntry("food budget 10000")).toBeNull()
    expect(quickEntry("/expenses 5")).toBeNull()
    expect(quickEntry("kal swiggy wale ko 500 diye the")).toBeNull()
    expect(quickEntry("show goals 2")).toBeNull()
  })

  it("shows instantly only what will be saved without asking", () => {
    expect(instantEntry("450 swiggy")).not.toBeNull()
    expect(instantEntry("spent 60000 on laptop")).toBeNull()
  })
})
