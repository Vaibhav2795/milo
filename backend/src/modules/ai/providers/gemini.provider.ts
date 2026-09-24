import type { AICompletionRequest, AIProvider } from "../ai.provider.js"
import type { ChatFetch } from "../chat-completions.js"

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models"

const responseSchema = {
  anyOf: [
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["CREATE_TRANSACTION"] },
        language: {
          type: "string",
          enum: ["ENGLISH", "HINDI", "HINGLISH"],
        },
        type: { type: "string", enum: ["EXPENSE", "INCOME", "TRANSFER"] },
        amount: { type: "string" },
        merchant: { type: "string", nullable: true },
        currency: { type: "string" },
        transactionDate: { type: "string", nullable: true },
      },
      required: [
        "intent",
        "language",
        "type",
        "amount",
        "merchant",
        "currency",
        "transactionDate",
      ],
      propertyOrdering: [
        "intent",
        "language",
        "type",
        "amount",
        "merchant",
        "currency",
        "transactionDate",
      ],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["CREATE_TRANSACTIONS"] },
        language: {
          type: "string",
          enum: ["ENGLISH", "HINDI", "HINGLISH"],
        },
        transactions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              type: { type: "string", enum: ["EXPENSE", "INCOME", "TRANSFER"] },
              amount: { type: "string" },
              merchant: { type: "string", nullable: true },
              currency: { type: "string" },
              transactionDate: { type: "string", nullable: true },
            },
            required: [
              "type",
              "amount",
              "merchant",
              "currency",
              "transactionDate",
            ],
          },
        },
      },
      required: ["intent", "language", "transactions"],
      propertyOrdering: ["intent", "language", "transactions"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["GET_BUDGET"] },
        language: {
          type: "string",
          enum: ["ENGLISH", "HINDI", "HINGLISH"],
        },
        category: { type: "string" },
      },
      required: ["intent", "language", "category"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["GET_BUDGET_STATUS"] },
        language: {
          type: "string",
          enum: ["ENGLISH", "HINDI", "HINGLISH"],
        },
        category: { type: "string" },
      },
      required: ["intent", "language", "category"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["CREATE_BUDGET"] },
        language: {
          type: "string",
          enum: ["ENGLISH", "HINDI", "HINGLISH"],
        },
        category: { type: "string" },
        amount: { type: "string" },
      },
      required: ["intent", "language", "category", "amount"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["UPDATE_BUDGET"] },
        language: {
          type: "string",
          enum: ["ENGLISH", "HINDI", "HINGLISH"],
        },
        category: { type: "string" },
        amount: { type: "string" },
      },
      required: ["intent", "language", "category", "amount"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["CREATE_RECURRING_TRANSACTION"] },
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
        transaction: {
          type: "object",
          properties: {
            type: { type: "string", enum: ["EXPENSE", "INCOME", "TRANSFER"] },
            amount: { type: "string" },
            merchant: { type: "string", nullable: true },
            category: { type: "string", nullable: true },
            frequency: {
              type: "string",
              enum: ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"],
            },
            currency: { type: "string" },
            startDate: { type: "string", nullable: true },
            endDate: { type: "string", nullable: true },
            nextRunDate: { type: "string", nullable: true },
          },
          required: [
            "type",
            "amount",
            "merchant",
            "category",
            "frequency",
            "currency",
            "startDate",
            "endDate",
            "nextRunDate",
          ],
        },
      },
      required: ["intent", "language", "transaction"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["GET_RECURRING_TRANSACTIONS"] },
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
      },
      required: ["intent", "language"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["UPDATE_RECURRING_TRANSACTION"] },
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
        merchant: { type: "string" },
        isActive: { type: "boolean", nullable: true },
        amount: { type: "string", nullable: true },
        nextRunDate: { type: "string", nullable: true },
      },
      required: ["intent", "language", "merchant", "isActive", "amount", "nextRunDate"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["DELETE_RECURRING_TRANSACTION"] },
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
        merchant: { type: "string" },
      },
      required: ["intent", "language", "merchant"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["GET_SUMMARY"] },
        language: {
          type: "string",
          enum: ["ENGLISH", "HINDI", "HINGLISH"],
        },
      },
      required: ["intent", "language"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["GET_TRANSACTIONS"] },
      },
      required: ["intent"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["UNKNOWN"] },
      },
      required: ["intent"],
    },
  ],
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string
      }>
    }
    finishReason?: string
  }>
  error?: {
    message?: string
  }
}

export class GeminiProvider implements AIProvider {
  readonly name = "gemini"

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly fetchImpl?: ChatFetch,
  ) {}

  async complete(request: AICompletionRequest): Promise<string> {
    const fetchImpl = this.fetchImpl ?? fetch

    const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(
      this.model,
    )}:generateContent`

    const response = await fetchImpl(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": this.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: request.system }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: request.user }],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
          responseSchema,
        },
      }),
      signal: AbortSignal.timeout(20_000),
    })

    const raw = await response.text()

    if (!response.ok) {
      throw new Error(
        `gemini request failed with status ${response.status}${readGeminiError(raw, this.apiKey)}`,
      )
    }

    let data: GeminiResponse

    try {
      data = JSON.parse(raw) as GeminiResponse
    } catch {
      throw new Error("gemini returned an unreadable response")
    }

    const text = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim()

    if (!text) {
      throw new Error("gemini returned an empty response")
    }

    return text
  }
}

function readGeminiError(raw: string, apiKey: string): string {
  try {
    const body = JSON.parse(raw) as GeminiResponse
    const message = body.error?.message?.trim()

    if (!message || message.includes(apiKey)) {
      return ""
    }

    return `: ${message.slice(0, 300)}`
  } catch {
    return ""
  }
}
