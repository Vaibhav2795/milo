import { describe, expect, it } from "vitest"

import { financialIntentSchema } from "../src/modules/ai/ai.schemas.js"

describe("financialIntentSchema", () => {
  it("accepts the existing CREATE_TRANSACTION intent", () => {
    const parsed = financialIntentSchema.safeParse({
      intent: "CREATE_TRANSACTION",
      type: "EXPENSE",
      amount: "450",
      merchant: "Swiggy",
      currency: "INR",
      transactionDate: null,
    })

    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data).toEqual({
        intent: "CREATE_TRANSACTION",
        type: "EXPENSE",
        amount: "450",
        merchant: "Swiggy",
        currency: "INR",
        transactionDate: null,
      })
    }
  })

  it("accepts CREATE_TRANSACTIONS with one or more transactions", () => {
    const parsed = financialIntentSchema.safeParse({
      intent: "CREATE_TRANSACTIONS",
      transactions: [
        {
          type: "EXPENSE",
          amount: "450",
          merchant: "Swiggy",
          currency: "INR",
          transactionDate: null,
        },
        {
          type: "INCOME",
          amount: "120000",
          merchant: "salary",
          currency: "INR",
          transactionDate: null,
        },
        {
          type: "TRANSFER",
          amount: "5000",
          merchant: "mom",
          currency: "INR",
          transactionDate: null,
        },
      ],
    })

    expect(parsed.success).toBe(true)
    if (parsed.success && parsed.data.intent === "CREATE_TRANSACTIONS") {
      expect(parsed.data.transactions).toHaveLength(3)
      expect(parsed.data.transactions[0]).toEqual({
        type: "EXPENSE",
        amount: "450",
        merchant: "Swiggy",
        currency: "INR",
        transactionDate: null,
      })
    }
  })

  it("rejects CREATE_TRANSACTIONS with an empty transactions array", () => {
    const parsed = financialIntentSchema.safeParse({
      intent: "CREATE_TRANSACTIONS",
      transactions: [],
    })

    expect(parsed.success).toBe(false)
  })

  it("rejects CREATE_TRANSACTIONS when a transaction is missing required fields", () => {
    const parsed = financialIntentSchema.safeParse({
      intent: "CREATE_TRANSACTIONS",
      transactions: [
        {
          type: "EXPENSE",
          merchant: "Swiggy",
          currency: "INR",
          transactionDate: null,
        },
      ],
    })

    expect(parsed.success).toBe(false)
  })

  it("rejects CREATE_TRANSACTIONS when a transaction amount is invalid", () => {
    const parsed = financialIntentSchema.safeParse({
      intent: "CREATE_TRANSACTIONS",
      transactions: [
        {
          type: "EXPENSE",
          amount: "ten rupees",
          merchant: "Swiggy",
          currency: "INR",
          transactionDate: null,
        },
      ],
    })

    expect(parsed.success).toBe(false)
  })

  it("accepts ENGLISH, HINDI, and HINGLISH on a single transaction", () => {
    for (const language of ["ENGLISH", "HINDI", "HINGLISH"] as const) {
      const parsed = financialIntentSchema.safeParse({
        intent: "CREATE_TRANSACTION",
        language,
        type: "EXPENSE",
        amount: "500",
        merchant: "Swiggy",
        currency: "INR",
        transactionDate: null,
      })

      expect(parsed.success).toBe(true)
      if (parsed.success && parsed.data.intent === "CREATE_TRANSACTION") {
        expect(parsed.data.language).toBe(language)
        expect(parsed.data).toEqual({
          intent: "CREATE_TRANSACTION",
          language,
          type: "EXPENSE",
          amount: "500",
          merchant: "Swiggy",
          currency: "INR",
          transactionDate: null,
        })
      }
    }
  })

  it("accepts language at the top level of CREATE_TRANSACTIONS", () => {
    const parsed = financialIntentSchema.safeParse({
      intent: "CREATE_TRANSACTIONS",
      language: "HINGLISH",
      transactions: [
        {
          type: "INCOME",
          amount: "50000",
          merchant: "Salary",
          currency: "INR",
          transactionDate: null,
        },
        {
          type: "TRANSFER",
          amount: "500",
          merchant: "Mom",
          currency: "INR",
          transactionDate: null,
        },
      ],
    })

    expect(parsed.success).toBe(true)
    if (parsed.success && parsed.data.intent === "CREATE_TRANSACTIONS") {
      expect(parsed.data.language).toBe("HINGLISH")
      expect(parsed.data.transactions[0]).not.toHaveProperty("language")
    }
  })

  it("rejects a language outside ENGLISH, HINDI, and HINGLISH", () => {
    const parsed = financialIntentSchema.safeParse({
      intent: "CREATE_TRANSACTION",
      language: "SPANISH",
      type: "EXPENSE",
      amount: "500",
      merchant: "Swiggy",
      currency: "INR",
      transactionDate: null,
    })

    expect(parsed.success).toBe(false)
  })

  it.each([
    ["GET_BUDGET", { category: "food" }],
    ["GET_BUDGET_STATUS", { category: "shopping" }],
  ] as const)("accepts %s", (intent, fields) => {
    expect(
      financialIntentSchema.safeParse({
        intent,
        language: "ENGLISH",
        ...fields,
      }).success,
    ).toBe(true)
  })

  it("requires a category and amount for CREATE_BUDGET and UPDATE_BUDGET", () => {
    expect(
      financialIntentSchema.safeParse({
        intent: "CREATE_BUDGET",
        language: "HINDI",
        category: "food",
        amount: "10000",
      }).success,
    ).toBe(true)
    expect(
      financialIntentSchema.safeParse({
        intent: "UPDATE_BUDGET",
        language: "HINGLISH",
        category: "food",
        amount: "15000",
      }).success,
    ).toBe(true)
    expect(
      financialIntentSchema.safeParse({
        intent: "CREATE_BUDGET",
        category: "food",
      }).success,
    ).toBe(false)
    expect(
      financialIntentSchema.safeParse({
        intent: "UPDATE_BUDGET",
        amount: "15000",
      }).success,
    ).toBe(false)
  })

  it("still accepts GET_SUMMARY, GET_TRANSACTIONS, and UNKNOWN", () => {
    expect(financialIntentSchema.safeParse({ intent: "GET_SUMMARY" }).success).toBe(
      true,
    )
    expect(
      financialIntentSchema.safeParse({ intent: "GET_TRANSACTIONS" }).success,
    ).toBe(true)
    expect(financialIntentSchema.safeParse({ intent: "UNKNOWN" }).success).toBe(true)
  })
})
