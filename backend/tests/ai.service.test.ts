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
  it("returns a valid CREATE_TRANSACTION intent", async () => {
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

  it("returns a valid CREATE_TRANSACTIONS intent unchanged", async () => {
    const transactions = [
      {
        type: "EXPENSE" as const,
        amount: "450",
        merchant: "Swiggy",
        currency: "INR",
        transactionDate: null,
      },
    ]

    const service = new AIService(
      providerReturning(
        JSON.stringify({
          intent: "CREATE_TRANSACTIONS",
          transactions,
        }),
      ),
    )

    await expect(service.parseFinancialIntent("spent 450 on Swiggy")).resolves.toEqual({
      intent: "CREATE_TRANSACTIONS",
      transactions,
    })
  })

  it("returns CREATE_TRANSACTIONS with two transactions unchanged", async () => {
    const provider = providerReturning(
      JSON.stringify({
        intent: "CREATE_TRANSACTIONS",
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
      }),
    )
    const service = new AIService(provider)

    await expect(
      service.parseFinancialIntent("received 50000 salary and transferred 500 to mom"),
    ).resolves.toEqual({
      intent: "CREATE_TRANSACTIONS",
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

    expect(provider.complete).toHaveBeenCalledWith(
      expect.objectContaining({
        user: "received 50000 salary and transferred 500 to mom",
        system: expect.stringMatching(
          /CREATE_TRANSACTIONS[\s\S]*received 50000 salary and transferred 500 to mom/,
        ),
      }),
    )
  })

  it("instructs the model with Devanagari Hindi and Latin Hinglish examples", async () => {
    const provider = providerReturning(JSON.stringify({ intent: "UNKNOWN" }))
    const service = new AIService(provider)

    await service.parseFinancialIntent("hello")

    const system = vi.mocked(provider.complete).mock.calls[0]?.[0]?.system ?? ""

    expect(system).toContain(
      "Use HINDI when the user message contains Devanagari/Hindi script, even if English words or brand names are mixed in.",
    )
    expect(system).toContain(
      '"500 Swiggy में जोड़ दिया" -> {"intent":"CREATE_TRANSACTION","language":"HINDI"',
    )
    expect(system).toContain(
      '"मैंने Swiggy पर 500 खर्च किए" -> {"intent":"CREATE_TRANSACTION","language":"HINDI"',
    )
    expect(system).toContain(
      '"Swiggy mein 500 add kar diya" -> {"intent":"CREATE_TRANSACTION","language":"HINGLISH"',
    )
    expect(system).toContain(
      '"I spent 500 on Swiggy" -> {"intent":"CREATE_TRANSACTION","language":"ENGLISH"',
    )
  })

  it("returns GET_SUMMARY", async () => {
    const service = new AIService(
      providerReturning(JSON.stringify({ intent: "GET_SUMMARY" })),
    )

    await expect(
      service.parseFinancialIntent("how much did I spend this month?"),
    ).resolves.toEqual({
      intent: "GET_SUMMARY",
    })
  })

  it("returns GET_TRANSACTIONS", async () => {
    const service = new AIService(
      providerReturning(JSON.stringify({ intent: "GET_TRANSACTIONS" })),
    )

    await expect(service.parseFinancialIntent("show my recent transactions")).resolves.toEqual({
      intent: "GET_TRANSACTIONS",
    })
  })

  it("returns UNKNOWN when the provider response is not a valid intent", async () => {
    const service = new AIService(
      providerReturning('{"intent":"CREATE_TRANSACTION","amount":"10k"}'),
    )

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
