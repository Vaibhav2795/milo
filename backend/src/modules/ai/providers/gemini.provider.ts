import { reportAiUsage } from "../../usage/ai-usage.js"
import type { AICompletionRequest, AIProvider } from "../ai.provider.js"
import type { ChatFetch } from "../chat-completions.js"

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models"

const correctionObjectSchema = {
  type: "object",
  properties: {
    amount: { type: "string", nullable: true },
    merchant: { type: "string", nullable: true },
    category: { type: "string", nullable: true },
    type: { type: "string", enum: ["EXPENSE", "INCOME", "TRANSFER"], nullable: true },
    description: { type: "string", nullable: true },
    transactionDate: { type: "string", nullable: true },
    latest: { type: "boolean", nullable: true },
  },
}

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
        intent: { type: "string", enum: ["UPDATE_TRANSACTION"] },
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
        transactionId: { type: "string", nullable: true },
        target: correctionObjectSchema,
        changes: correctionObjectSchema,
      },
      required: ["intent", "language", "transactionId", "target", "changes"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["DELETE_TRANSACTION"] },
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
        transactionId: { type: "string", nullable: true },
        target: correctionObjectSchema,
      },
      required: ["intent", "language", "transactionId", "target"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["CREATE_MERCHANT_RULE"] },
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
        merchant: { type: "string" },
        category: { type: "string" },
      },
      required: ["intent", "language", "merchant", "category"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["DELETE_MERCHANT_RULE"] },
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
        merchant: { type: "string" },
      },
      required: ["intent", "language", "merchant"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["GET_MERCHANT_RULES"] },
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
      },
      required: ["intent", "language"],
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
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
        merchant: { type: "string", nullable: true },
        category: { type: "string", nullable: true },
        type: {
          type: "string",
          enum: ["EXPENSE", "INCOME", "TRANSFER"],
          nullable: true,
        },
        dateFrom: { type: "string", nullable: true },
        dateTo: { type: "string", nullable: true },
        minAmount: { type: "string", nullable: true },
        maxAmount: { type: "string", nullable: true },
        sortBy: {
          type: "string",
          enum: ["DATE_DESC", "DATE_ASC", "AMOUNT_DESC", "AMOUNT_ASC"],
          nullable: true,
        },
        limit: { type: "integer", nullable: true },
      },
      required: ["intent"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["GET_INSIGHTS"] },
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
      },
      required: ["intent", "language"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["CREATE_GOAL"] },
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
        goal: {
          type: "object",
          properties: {
            name: { type: "string", nullable: true },
            targetAmount: { type: "string", nullable: true },
            currency: { type: "string", nullable: true },
            targetDate: { type: "string", nullable: true },
          },
          required: ["name", "targetAmount"],
        },
      },
      required: ["intent", "goal"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["GET_GOALS"] },
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
        scope: { type: "string", enum: ["ACTIVE", "ARCHIVED", "ALL"], nullable: true },
      },
      required: ["intent"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["GET_GOAL", "GET_GOAL_PROGRESS", "GET_GOAL_CONTRIBUTIONS", "DELETE_GOAL"] },
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
        goalId: { type: "string", nullable: true },
        goalName: { type: "string", nullable: true },
      },
      required: ["intent"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["UPDATE_GOAL"] },
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
        goalId: { type: "string", nullable: true },
        goalName: { type: "string", nullable: true },
        changes: {
          type: "object",
          properties: {
            name: { type: "string", nullable: true },
            targetAmount: { type: "string", nullable: true },
            currency: { type: "string", nullable: true },
            targetDate: { type: "string", nullable: true },
            status: { type: "string", enum: ["ACTIVE", "COMPLETED", "ARCHIVED"], nullable: true },
          },
        },
      },
      required: ["intent", "changes"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["CREATE_GOAL_CONTRIBUTION"] },
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
        goalId: { type: "string", nullable: true },
        goalName: { type: "string", nullable: true },
        amount: { type: "string", nullable: true },
        note: { type: "string", nullable: true },
      },
      required: ["intent", "amount"],
    },
    {
      type: "object",
      properties: {
        intent: { type: "string", enum: ["DELETE_GOAL_CONTRIBUTION"] },
        language: { type: "string", enum: ["ENGLISH", "HINDI", "HINGLISH"] },
        goalId: { type: "string", nullable: true },
        goalName: { type: "string", nullable: true },
        contributionId: { type: "string", nullable: true },
        amount: { type: "string", nullable: true },
        latest: { type: "boolean", nullable: true },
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
  usageMetadata?: GeminiUsage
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
    try {
      return await this.request(request)
    } catch (error) {
      if (!isTimeout(error)) {
        throw error
      }

      return this.request(request)
    }
  }

  private async request(request: AICompletionRequest): Promise<string> {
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
      signal: AbortSignal.timeout(35_000),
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

    reportGeminiUsage(this.model, data.usageMetadata)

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

function isTimeout(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  const name = error instanceof Error ? error.name : ""

  return name === "TimeoutError" || name === "AbortError" || message.includes("aborted due to timeout")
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

/** Gemini's token counts. Thinking tokens are billed as output. */
export type GeminiUsage = { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number }

export function reportGeminiUsage(model: string, usage: GeminiUsage | undefined) {
  reportAiUsage({
    provider: "gemini",
    model,
    inputTokens: usage?.promptTokenCount,
    outputTokens: (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0),
  })
}
