import { describe, expect, it, vi } from "vitest"

import type { FinancialIntentResult } from "../src/modules/ai/ai.types.js"
import { resolveIntent } from "../src/modules/telegram/message.router.js"

function naturalLanguageParser(intent: FinancialIntentResult) {
  return vi.fn(async () => intent)
}

describe("resolveIntent", () => {
  it("does not send /link to the language model", async () => {
    const parseNaturalLanguage = naturalLanguageParser({ intent: "UNKNOWN" })

    await resolveIntent("/link abc123", parseNaturalLanguage)
    await resolveIntent("/link", parseNaturalLanguage)

    expect(parseNaturalLanguage).not.toHaveBeenCalled()
  })

  it("keeps /start on the deterministic parser", async () => {
    const parseNaturalLanguage = naturalLanguageParser({ intent: "UNKNOWN" })

    await expect(resolveIntent("/start", parseNaturalLanguage)).resolves.toEqual({
      intent: "START",
    })
    expect(parseNaturalLanguage).not.toHaveBeenCalled()
  })

  it("keeps /expense 450 Swiggy on the deterministic parser", async () => {
    const parseNaturalLanguage = naturalLanguageParser({ intent: "UNKNOWN" })

    await expect(
      resolveIntent("/expense 450 Swiggy", parseNaturalLanguage),
    ).resolves.toEqual({
      intent: "CREATE_TRANSACTION",
      type: "EXPENSE",
      amount: "450",
      merchant: "Swiggy",
      currency: "INR",
      transactionDate: null,
    })
    expect(parseNaturalLanguage).not.toHaveBeenCalled()
  })

  it("keeps /income 210000 Salary on the deterministic parser", async () => {
    const parseNaturalLanguage = naturalLanguageParser({ intent: "UNKNOWN" })

    await expect(
      resolveIntent("/income 210000 Salary", parseNaturalLanguage),
    ).resolves.toEqual({
      intent: "CREATE_TRANSACTION",
      type: "INCOME",
      amount: "210000",
      merchant: "Salary",
      currency: "INR",
      transactionDate: null,
    })
    expect(parseNaturalLanguage).not.toHaveBeenCalled()
  })

  it("keeps /transfer 10000 Mom on the deterministic parser", async () => {
    const parseNaturalLanguage = naturalLanguageParser({ intent: "UNKNOWN" })

    await expect(
      resolveIntent("/transfer 10000 Mom", parseNaturalLanguage),
    ).resolves.toEqual({
      intent: "CREATE_TRANSACTION",
      type: "TRANSFER",
      amount: "10000",
      merchant: "Mom",
      currency: "INR",
      transactionDate: null,
    })
    expect(parseNaturalLanguage).not.toHaveBeenCalled()
  })

  it("keeps /summary and /transactions on the deterministic parser", async () => {
    const parseNaturalLanguage = naturalLanguageParser({ intent: "UNKNOWN" })

    await expect(resolveIntent("/summary", parseNaturalLanguage)).resolves.toEqual({
      intent: "GET_SUMMARY",
    })
    await expect(
      resolveIntent("/transactions", parseNaturalLanguage),
    ).resolves.toEqual({
      intent: "GET_TRANSACTIONS",
    })
    expect(parseNaturalLanguage).not.toHaveBeenCalled()
  })

  it("keeps a malformed known command off the AI parser", async () => {
    const parseNaturalLanguage = naturalLanguageParser({
      intent: "CREATE_TRANSACTION",
      type: "EXPENSE",
      amount: "450",
      merchant: "Swiggy",
      currency: "INR",
      transactionDate: null,
    })

    await expect(
      resolveIntent("/expense 450", parseNaturalLanguage),
    ).resolves.toEqual({
      intent: "UNKNOWN",
      source: "command",
    })
    expect(parseNaturalLanguage).not.toHaveBeenCalled()
  })

  it("sends free-form text to the AI parser", async () => {
    const parsed: FinancialIntentResult = {
      intent: "CREATE_TRANSACTION",
      type: "EXPENSE",
      amount: "450",
      merchant: "Swiggy",
      currency: "INR",
      transactionDate: null,
    }
    const parseNaturalLanguage = naturalLanguageParser(parsed)

    await expect(
      resolveIntent("spent 450 on Swiggy", parseNaturalLanguage),
    ).resolves.toEqual(parsed)
    expect(parseNaturalLanguage).toHaveBeenCalledWith("spent 450 on Swiggy")
  })

  it.each([
    "Change my Zomato transaction to 1220",
    "Change the Zomato transaction to ₹1220",
    "Update my Zomato transaction to 1220",
    "Make my Zomato transaction ₹1220",
    "Change Zomato to 1220",
  ])("routes %s without calling AI", async (text) => {
    const parseNaturalLanguage = vi.fn()

    await expect(resolveIntent(text, parseNaturalLanguage)).resolves.toMatchObject({
      intent: "UPDATE_TRANSACTION",
      target: { merchant: "Zomato" },
      changes: { amount: "1220" },
    })
    expect(parseNaturalLanguage).not.toHaveBeenCalled()
  })

  it("routes a delete without calling AI", async () => {
    const parseNaturalLanguage = vi.fn()

    await expect(resolveIntent("Delete my Zomato transaction", parseNaturalLanguage)).resolves.toMatchObject({
      intent: "DELETE_TRANSACTION",
      target: { merchant: "Zomato" },
    })
    expect(parseNaturalLanguage).not.toHaveBeenCalled()
  })

  it("sends an unknown slash token to the AI parser", async () => {
    const parseNaturalLanguage = naturalLanguageParser({ intent: "UNKNOWN" })

    await expect(resolveIntent("/hello", parseNaturalLanguage)).resolves.toEqual({
      intent: "UNKNOWN",
      source: "ai",
    })
    expect(parseNaturalLanguage).toHaveBeenCalledWith("/hello")
  })
})
