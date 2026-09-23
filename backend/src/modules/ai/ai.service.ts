import { financialIntentSchema } from "./ai.schemas.js"
import type { AIProvider } from "./ai.provider.js"
import type { FinancialIntentResult } from "./ai.types.js"

const SYSTEM_PROMPT = `You convert one personal-finance chat message into one JSON object.

Return JSON only. No markdown.

Never return a partial CREATE_TRANSACTION object.
If the message does not contain enough information for a valid transaction, return {"intent":"UNKNOWN"}.

CREATE_TRANSACTION must include every field:
{"intent":"CREATE_TRANSACTION","type":"EXPENSE"|"INCOME"|"TRANSFER","amount":"<digits with optional 2 decimal places>","merchant":"<string or null>","currency":"INR","transactionDate":null}

type, amount, and currency are required.
merchant is required and may be null only when the message does not identify a merchant.
currency is required. Use INR when the amount is in rupees or no currency is specified.
transactionDate is required. Use an ISO-8601 UTC datetime ending in Z only when the user names a specific calendar date. Otherwise use null.

Other allowed objects:
{"intent":"GET_SUMMARY"}
{"intent":"GET_TRANSACTIONS"}
{"intent":"UNKNOWN"}

Rules:
- Money spent, paid, or bought is EXPENSE.
- Money received, earned, or paid to the user is INCOME.
- Money sent, transferred, or given to someone else is TRANSFER.
- Questions about spending or a monthly summary are GET_SUMMARY.
- Requests to list or show transactions are GET_TRANSACTIONS.
- Anything else, including "hello", is UNKNOWN.
- Never invent an amount, merchant, transaction type, or date.
- amount is a plain decimal string. Convert Indian shorthand: 10k = 10000, 2.1 lakh = 210000, 1 crore = 10000000.

Examples:
"spent 450 on Swiggy" -> {"intent":"CREATE_TRANSACTION","type":"EXPENSE","amount":"450","merchant":"Swiggy","currency":"INR","transactionDate":null}
"I spent ₹850 at Zomato" -> {"intent":"CREATE_TRANSACTION","type":"EXPENSE","amount":"850","merchant":"Zomato","currency":"INR","transactionDate":null}
"paid 1200 for electricity" -> {"intent":"CREATE_TRANSACTION","type":"EXPENSE","amount":"1200","merchant":"electricity","currency":"INR","transactionDate":null}
"I received 120000 salary" -> {"intent":"CREATE_TRANSACTION","type":"INCOME","amount":"120000","merchant":"salary","currency":"INR","transactionDate":null}
"sent 5000 to mom" -> {"intent":"CREATE_TRANSACTION","type":"TRANSFER","amount":"5000","merchant":"mom","currency":"INR","transactionDate":null}
"hello" -> {"intent":"UNKNOWN"}`

export class AIService {
  constructor(private readonly provider: AIProvider) {}

  async parseFinancialIntent(text: string): Promise<FinancialIntentResult> {
    const raw = await this.provider.complete({
      system: SYSTEM_PROMPT,
      user: text,
    })

    return parseModelIntent(raw)
  }
}

export function parseModelIntent(raw: string): FinancialIntentResult {
  let value: unknown

  try {
    value = readModelJson(raw)
  } catch {
    return { intent: "UNKNOWN" }
  }

  const sanitized = sanitizeIntent(value)
  const parsed = financialIntentSchema.safeParse(sanitized)

  if (parsed.success) {
    return parsed.data
  }

  if (isRecord(sanitized) && sanitized.intent === "CREATE_TRANSACTION") {
    const retried = financialIntentSchema.safeParse({
      ...sanitized,
      transactionDate: null,
    })

    if (retried.success) {
      return retried.data
    }
  }

  return { intent: "UNKNOWN" }
}

function readModelJson(raw: string): unknown {
  const trimmed = raw.trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = (fenced?.[1] ?? trimmed).trim()

  return JSON.parse(candidate)
}

function sanitizeIntent(value: unknown): unknown {
  if (!isRecord(value)) {
    return value
  }

  const record = { ...value }

  if (typeof record.currency === "string") {
    record.currency = record.currency.trim().toUpperCase()
  }

  if (typeof record.merchant === "string") {
    const merchant = record.merchant.trim()
    record.merchant = merchant.length > 0 ? merchant.slice(0, 255) : null
  }

  if (typeof record.amount === "number" && Number.isFinite(record.amount)) {
    record.amount = formatAmount(record.amount)
  }

  if (typeof record.amount === "string") {
    record.amount = record.amount.replace(/,/g, "").trim()
  }

  return record
}

function formatAmount(value: number): string {
  if (value < 0) {
    return ""
  }

  const rounded = Math.round(value * 100) / 100

  return rounded
    .toFixed(2)
    .replace(/\.00$/, "")
    .replace(/(\.\d)0$/, "$1")
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
