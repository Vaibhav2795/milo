import { describe, expect, it, vi } from "vitest"

import { AIParser } from "../src/modules/ai/ai.parser.js"
import { AIService } from "../src/modules/ai/ai.service.js"
import type { ChatFetch } from "../src/modules/ai/chat-completions.js"
import { GeminiProvider } from "../src/modules/ai/providers/gemini.provider.js"

const API_KEY = "test-gemini-key"

function geminiResponse(text: string, status = 200) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    if (!url.includes(":generateContent") || !init?.body) {
      throw new Error("unexpected gemini request")
    }

    if (status !== 200) {
      return new Response("nope", { status })
    }

    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text }] } }],
      }),
      { status: 200 },
    )
  }) satisfies ChatFetch
}

function parserFor<T extends ChatFetch>(fetchImpl: T) {
  const provider = new GeminiProvider(
    API_KEY,
    "gemini-2.5-flash-lite",
    fetchImpl,
  )

  return {
    provider,
    fetchImpl,
    parser: new AIParser(new AIService(provider)),
  }
}

describe("GeminiProvider", () => {
  it("parses a valid expense", async () => {
    const { parser, fetchImpl } = parserFor(
      geminiResponse(
        JSON.stringify({
          intent: "CREATE_TRANSACTION",
          type: "EXPENSE",
          amount: "450",
          merchant: "Swiggy",
          currency: "INR",
          transactionDate: null,
        }),
      ),
    )

    await expect(parser.parse("spent 450 on Swiggy")).resolves.toEqual({
      intent: "CREATE_TRANSACTION",
      type: "EXPENSE",
      amount: "450",
      merchant: "Swiggy",
      currency: "INR",
      transactionDate: null,
    })

    const [url, init] = fetchImpl.mock.calls[0] ?? []
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent",
    )
    expect(url).not.toContain(API_KEY)
    expect(init?.headers).toEqual(
      expect.objectContaining({
        "x-goog-api-key": API_KEY,
      }),
    )

    const body = JSON.parse(String(init?.body))
    expect(body.contents[0].parts[0].text).toBe("spent 450 on Swiggy")
    expect(body.generationConfig.responseMimeType).toBe("application/json")
    expect(body.generationConfig.temperature).toBe(0)
    expect(body.generationConfig.responseSchema.anyOf[0].required).toEqual([
      "intent",
      "language",
      "type",
      "amount",
      "merchant",
      "currency",
      "transactionDate",
    ])
    expect(body.systemInstruction.parts[0].text).toContain("Never invent")
  })

  it("retries once when Gemini times out", async () => {
    const fetchImpl = vi
      .fn<ChatFetch>()
      .mockRejectedValueOnce(new DOMException("The operation was aborted due to timeout", "TimeoutError"))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        intent: "CREATE_TRANSACTION",
                        type: "EXPENSE",
                        amount: "500",
                        merchant: "Blinkit",
                        currency: "INR",
                        transactionDate: null,
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        ),
      )

    const { parser } = parserFor(fetchImpl)

    await expect(parser.parse("spent 500 on Blinkit")).resolves.toMatchObject({
      intent: "CREATE_TRANSACTION",
      amount: "500",
      merchant: "Blinkit",
    })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it("parses income", async () => {
    const { parser } = parserFor(
      geminiResponse(
        JSON.stringify({
          intent: "CREATE_TRANSACTION",
          type: "INCOME",
          amount: "120000",
          merchant: "salary",
          currency: "INR",
          transactionDate: null,
        }),
      ),
    )

    await expect(parser.parse("salary 120000 received")).resolves.toMatchObject({
      intent: "CREATE_TRANSACTION",
      type: "INCOME",
      amount: "120000",
    })
  })

  it("parses a transfer", async () => {
    const { parser } = parserFor(
      geminiResponse(
        JSON.stringify({
          intent: "CREATE_TRANSACTION",
          type: "TRANSFER",
          amount: "5000",
          merchant: "mom",
          currency: "INR",
          transactionDate: null,
        }),
      ),
    )

    await expect(parser.parse("sent 5000 to mom")).resolves.toMatchObject({
      intent: "CREATE_TRANSACTION",
      type: "TRANSFER",
      amount: "5000",
      merchant: "mom",
    })
  })

  it("parses a summary question", async () => {
    const { parser } = parserFor(
      geminiResponse(JSON.stringify({ intent: "GET_SUMMARY" })),
    )

    await expect(
      parser.parse("how much did I spend this month?"),
    ).resolves.toEqual({
      intent: "GET_SUMMARY",
    })
  })

  it("parses a transactions question", async () => {
    const { parser } = parserFor(
      geminiResponse(JSON.stringify({ intent: "GET_TRANSACTIONS" })),
    )

    await expect(parser.parse("show recent transactions")).resolves.toEqual({
      intent: "GET_TRANSACTIONS",
    })
  })

  it("returns UNKNOWN for an invalid intent", async () => {
    const { parser } = parserFor(
      geminiResponse(JSON.stringify({ intent: "DELETE_EVERYTHING" })),
    )

    await expect(parser.parse("tell me a joke")).resolves.toEqual({
      intent: "UNKNOWN",
    })
  })

  it("returns UNKNOWN for malformed JSON", async () => {
    const { parser } = parserFor(geminiResponse("this is not json"))

    await expect(parser.parse("spent 450 on Swiggy")).resolves.toEqual({
      intent: "UNKNOWN",
    })
  })

  it("returns UNKNOWN when required fields are missing", async () => {
    const { parser } = parserFor(
      geminiResponse(JSON.stringify({ intent: "CREATE_TRANSACTION", type: "EXPENSE" })),
    )

    await expect(parser.parse("spent 450 on Swiggy")).resolves.toEqual({
      intent: "UNKNOWN",
    })
  })

  it("returns UNKNOWN when amount is missing", async () => {
    const { parser } = parserFor(
      geminiResponse(
        JSON.stringify({
          intent: "CREATE_TRANSACTION",
          type: "EXPENSE",
          merchant: "Swiggy",
          currency: "INR",
          transactionDate: null,
        }),
      ),
    )

    await expect(parser.parse("spent 450 on Swiggy")).resolves.toEqual({
      intent: "UNKNOWN",
    })
  })

  it("returns UNKNOWN when type is missing", async () => {
    const { parser } = parserFor(
      geminiResponse(
        JSON.stringify({
          intent: "CREATE_TRANSACTION",
          amount: "450",
          merchant: "Swiggy",
          currency: "INR",
          transactionDate: null,
        }),
      ),
    )

    await expect(parser.parse("spent 450 on Swiggy")).resolves.toEqual({
      intent: "UNKNOWN",
    })
  })

  it("returns UNKNOWN when currency is missing", async () => {
    const { parser } = parserFor(
      geminiResponse(
        JSON.stringify({
          intent: "CREATE_TRANSACTION",
          type: "EXPENSE",
          amount: "450",
          merchant: "Swiggy",
          transactionDate: null,
        }),
      ),
    )

    await expect(parser.parse("spent 450 on Swiggy")).resolves.toEqual({
      intent: "UNKNOWN",
    })
  })

  it("returns UNKNOWN for an explicit UNKNOWN intent", async () => {
    const { parser } = parserFor(
      geminiResponse(JSON.stringify({ intent: "UNKNOWN" })),
    )

    await expect(parser.parse("hello")).resolves.toEqual({
      intent: "UNKNOWN",
    })
  })

  it("clears an invalid transaction date and keeps the expense", async () => {
    const { parser } = parserFor(
      geminiResponse(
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

    await expect(parser.parse("spent 450 on Swiggy")).resolves.toEqual({
      intent: "CREATE_TRANSACTION",
      type: "EXPENSE",
      amount: "450",
      merchant: "Swiggy",
      currency: "INR",
      transactionDate: null,
    })
  })

  it("returns UNKNOWN for an invalid amount", async () => {
    const { parser } = parserFor(
      geminiResponse(
        JSON.stringify({
          intent: "CREATE_TRANSACTION",
          type: "EXPENSE",
          amount: "ten rupees",
          merchant: "Swiggy",
          currency: "INR",
          transactionDate: null,
        }),
      ),
    )

    await expect(parser.parse("spent 450 on Swiggy")).resolves.toEqual({
      intent: "UNKNOWN",
    })
  })

  it("returns UNKNOWN when the API fails and does not throw", async () => {
    const { parser, provider } = parserFor(geminiResponse("", 500))

    await expect(parser.parse("spent 450 on Swiggy")).resolves.toEqual({
      intent: "UNKNOWN",
    })
    await expect(
      provider.complete({ system: "Return JSON.", user: "spent 450 on Swiggy" }),
    ).rejects.toThrow(/500/)
    await expect(
      provider.complete({ system: "Return JSON.", user: "spent 450 on Swiggy" }),
    ).rejects.not.toThrow(API_KEY)
  })
})
