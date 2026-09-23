import { describe, expect, it, vi } from "vitest"

import { AIService } from "../src/modules/ai/ai.service.js"
import type { AIProvider } from "../src/modules/ai/ai.provider.js"

function providerReturning(content: string): AIProvider {
  return {
    name: "fake",
    complete: vi.fn(async () => content),
  }
}

describe("AIService", () => {
  it("asks the provider to parse a message and returns a validated intent", async () => {
    const provider = providerReturning(
      JSON.stringify({
        intent: "CREATE_TRANSACTION",
        type: "INCOME",
        amount: "210000",
        merchant: "Salary",
        currency: "inr",
        transactionDate: null,
      }),
    )
    const service = new AIService(provider)

    await expect(service.parseFinancialIntent("got salary of 2.1 lakh")).resolves.toEqual({
      intent: "CREATE_TRANSACTION",
      type: "INCOME",
      amount: "210000",
      merchant: "Salary",
      currency: "INR",
      transactionDate: null,
    })

    expect(provider.complete).toHaveBeenCalledWith(
      expect.objectContaining({
        user: "got salary of 2.1 lakh",
        system: expect.stringContaining("CREATE_TRANSACTION"),
      }),
    )
  })

  it("returns UNKNOWN when the provider response is not a valid intent", async () => {
    const service = new AIService(providerReturning("{\"intent\":\"CREATE_TRANSACTION\",\"amount\":\"10k\"}"))

    await expect(service.parseFinancialIntent("sent 10k to mom")).resolves.toEqual({
      intent: "UNKNOWN",
    })
  })

  it("reads JSON wrapped in a markdown fence", async () => {
    const service = new AIService(
      providerReturning(`\`\`\`json
{"intent":"GET_SUMMARY"}
\`\`\``),
    )

    await expect(
      service.parseFinancialIntent("how much did I spend this month?"),
    ).resolves.toEqual({
      intent: "GET_SUMMARY",
    })
  })

  it("drops an invalid transaction date instead of rejecting the expense", async () => {
    const service = new AIService(
      providerReturning(
        JSON.stringify({
          intent: "CREATE_TRANSACTION",
          type: "EXPENSE",
          amount: "450",
          merchant: "Swiggy",
          currency: "INR",
          transactionDate: "yesterday",
        }),
      ),
    )

    await expect(service.parseFinancialIntent("spent 450 on Swiggy")).resolves.toEqual({
      intent: "CREATE_TRANSACTION",
      type: "EXPENSE",
      amount: "450",
      merchant: "Swiggy",
      currency: "INR",
      transactionDate: null,
    })
  })
})
