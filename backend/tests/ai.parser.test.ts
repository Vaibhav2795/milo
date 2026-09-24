import { describe, expect, it, vi } from "vitest"

import { AIParser } from "../src/modules/ai/ai.parser.js"
import { AIService } from "../src/modules/ai/ai.service.js"
import type { AIProvider } from "../src/modules/ai/ai.provider.js"

describe("AIParser", () => {
  it("is disabled and returns UNKNOWN when no provider is configured", async () => {
    const parser = new AIParser(null)

    expect(parser.enabled).toBe(false)
    await expect(parser.parse("show my recent transactions")).resolves.toEqual({
      intent: "UNKNOWN",
    })
  })

  it("keeps the detected language on a single transaction", async () => {
    const cases = [
      {
        text: "I spent 500 on Swiggy",
        language: "ENGLISH",
      },
      {
        text: "मैंने Swiggy पर 500 खर्च किए",
        language: "HINDI",
      },
      {
        text: "maine Swiggy pe 500 kharch kiye",
        language: "HINGLISH",
      },
    ] as const

    for (const testCase of cases) {
      const provider: AIProvider = {
        name: "fake",
        complete: vi.fn(async () =>
          JSON.stringify({
            intent: "CREATE_TRANSACTION",
            language: testCase.language,
            type: "EXPENSE",
            amount: "500",
            merchant: "Swiggy",
            currency: "INR",
            transactionDate: null,
          }),
        ),
      }
      const parser = new AIParser(new AIService(provider))

      await expect(parser.parse(testCase.text)).resolves.toEqual({
        intent: "CREATE_TRANSACTION",
        language: testCase.language,
        type: "EXPENSE",
        amount: "500",
        merchant: "Swiggy",
        currency: "INR",
        transactionDate: null,
      })
    }
  })

  it("keeps language at the top level for multiple transactions", async () => {
    const provider: AIProvider = {
      name: "fake",
      complete: vi.fn(async () =>
        JSON.stringify({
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
              type: "EXPENSE",
              amount: "1200",
              merchant: "electricity",
              currency: "INR",
              transactionDate: null,
            },
          ],
        }),
      ),
    }
    const parser = new AIParser(new AIService(provider))

    await expect(
      parser.parse("salary 50000 aayi aur electricity pe 1200 kharch kiye"),
    ).resolves.toEqual({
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
          type: "EXPENSE",
          amount: "1200",
          merchant: "electricity",
          currency: "INR",
          transactionDate: null,
        },
      ],
    })
  })

  it("returns UNKNOWN when the provider fails", async () => {
    const provider: AIProvider = {
      name: "fake",
      complete: vi.fn(async () => {
        throw new Error("openai request failed with status 500")
      }),
    }
    const parser = new AIParser(new AIService(provider))

    expect(parser.enabled).toBe(true)
    await expect(parser.parse("sent 10k to mom")).resolves.toEqual({
      intent: "UNKNOWN",
    })
  })
})
