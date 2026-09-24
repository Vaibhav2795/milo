import { z } from "zod"

import { financialIntentSchema } from "./ai.schemas.js"
import type { AIProvider } from "./ai.provider.js"
import type { FinancialIntentResult } from "./ai.types.js"

const SYSTEM_PROMPT = `You convert one personal-finance chat message into one JSON object.

Return JSON only. No markdown.

If the message contains two or more separate financial actions, ALWAYS return CREATE_TRANSACTIONS. Do not collapse them into CREATE_TRANSACTION.

"received 50000 salary and transferred 500 to mom" -> {"intent":"CREATE_TRANSACTIONS","language":"ENGLISH","transactions":[{"type":"INCOME","amount":"50000","merchant":"Salary","currency":"INR","transactionDate":null},{"type":"TRANSFER","amount":"500","merchant":"Mom","currency":"INR","transactionDate":null}]}

Never return a partial CREATE_TRANSACTION or CREATE_TRANSACTIONS object.
If the message does not contain enough information for a valid transaction, return {"intent":"UNKNOWN"}.

Use CREATE_TRANSACTION for exactly one financial action.
CREATE_TRANSACTION must include every field:
{"intent":"CREATE_TRANSACTION","language":"ENGLISH"|"HINDI"|"HINGLISH","type":"EXPENSE"|"INCOME"|"TRANSFER","amount":"<digits with optional 2 decimal places>","merchant":"<string or null>","currency":"INR","transactionDate":null}

Use CREATE_TRANSACTIONS when the message contains two or more financial actions.
CREATE_TRANSACTIONS must include every field:
{"intent":"CREATE_TRANSACTIONS","language":"ENGLISH"|"HINDI"|"HINGLISH","transactions":[{"type":"EXPENSE"|"INCOME"|"TRANSFER","amount":"<digits with optional 2 decimal places>","merchant":"<string or null>","currency":"INR","transactionDate":null}]}
Each item in transactions must include type, amount, merchant, currency, and transactionDate.
Never put language inside a transaction object. language belongs only at the top level.
Never put multiple actions in CREATE_TRANSACTION.

For every transaction object:
- type, amount, and currency are required.
- merchant is required and may be null only when the message does not identify a merchant.
- currency is required. Use INR when the amount is in rupees or no currency is specified.
- transactionDate is required. Use an ISO-8601 UTC datetime ending in Z only when the user names a specific calendar date. Otherwise use null.

Other allowed objects:
{"intent":"GET_SUMMARY","language":"ENGLISH"|"HINDI"|"HINGLISH"}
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
- Detect the language of the user message and set language to one of ENGLISH, HINDI, or HINGLISH.
- ENGLISH: normal English messages, such as "I spent 500 on Swiggy".
- Use HINDI when the user message contains Devanagari/Hindi script, even if English words or brand names are mixed in.
- HINGLISH: Hindi written in Latin script with no Devanagari, such as "Swiggy mein 500 add kar diya".
- amount is a plain decimal string. Convert Indian shorthand: 10k = 10000, 2.1 lakh = 210000, 1 crore = 10000000.

Examples:
"spent 450 on Swiggy" -> {"intent":"CREATE_TRANSACTION","language":"ENGLISH","type":"EXPENSE","amount":"450","merchant":"Swiggy","currency":"INR","transactionDate":null}
"I spent 500 on Swiggy" -> {"intent":"CREATE_TRANSACTION","language":"ENGLISH","type":"EXPENSE","amount":"500","merchant":"Swiggy","currency":"INR","transactionDate":null}
"500 Swiggy में जोड़ दिया" -> {"intent":"CREATE_TRANSACTION","language":"HINDI","type":"EXPENSE","amount":"500","merchant":"Swiggy","currency":"INR","transactionDate":null}
"मैंने Swiggy पर 500 खर्च किए" -> {"intent":"CREATE_TRANSACTION","language":"HINDI","type":"EXPENSE","amount":"500","merchant":"Swiggy","currency":"INR","transactionDate":null}
"Swiggy mein 500 add kar diya" -> {"intent":"CREATE_TRANSACTION","language":"HINGLISH","type":"EXPENSE","amount":"500","merchant":"Swiggy","currency":"INR","transactionDate":null}
"maine Swiggy pe 500 kharch kiye" -> {"intent":"CREATE_TRANSACTION","language":"HINGLISH","type":"EXPENSE","amount":"500","merchant":"Swiggy","currency":"INR","transactionDate":null}
"I spent ₹850 at Zomato" -> {"intent":"CREATE_TRANSACTION","language":"ENGLISH","type":"EXPENSE","amount":"850","merchant":"Zomato","currency":"INR","transactionDate":null}
"paid 1200 for electricity" -> {"intent":"CREATE_TRANSACTION","language":"ENGLISH","type":"EXPENSE","amount":"1200","merchant":"electricity","currency":"INR","transactionDate":null}
"I received 120000 salary" -> {"intent":"CREATE_TRANSACTION","language":"ENGLISH","type":"INCOME","amount":"120000","merchant":"salary","currency":"INR","transactionDate":null}
"sent 5000 to mom" -> {"intent":"CREATE_TRANSACTION","language":"ENGLISH","type":"TRANSFER","amount":"5000","merchant":"mom","currency":"INR","transactionDate":null}
"received 50000 salary and transferred 500 to mom" -> {"intent":"CREATE_TRANSACTIONS","language":"ENGLISH","transactions":[{"type":"INCOME","amount":"50000","merchant":"Salary","currency":"INR","transactionDate":null},{"type":"TRANSFER","amount":"500","merchant":"Mom","currency":"INR","transactionDate":null}]}
"hello" -> {"intent":"UNKNOWN"}`

export class AIService {
  constructor(private readonly provider: AIProvider) {}

  async parseFinancialIntent(text: string): Promise<FinancialIntentResult> {
    const raw = await this.provider.complete({
      system: SYSTEM_PROMPT,
      user: text,
    })

    console.log("================================================")
    console.log("[AI RAW]", raw)
    console.log("================================================")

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
    if (parsed.data.intent === "CREATE_TRANSACTIONS") {
      return {
        intent: "CREATE_TRANSACTIONS",
        ...(parsed.data.language ? { language: parsed.data.language } : {}),
        transactions: parsed.data.transactions,
      }
    }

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

  if (
    isRecord(sanitized) &&
    sanitized.intent === "CREATE_TRANSACTIONS" &&
    Array.isArray(sanitized.transactions)
  ) {
    const retried = financialIntentSchema.safeParse({
      intent: "CREATE_TRANSACTIONS",
      ...(typeof sanitized.language === "string"
        ? { language: sanitized.language }
        : {}),
      transactions: sanitized.transactions.map((transaction) => {
        if (!isRecord(transaction)) {
          return transaction
        }

        return {
          ...transaction,
          transactionDate: isValidTransactionDate(transaction.transactionDate)
            ? transaction.transactionDate
            : null,
        }
      }),
    })

    if (retried.success && retried.data.intent === "CREATE_TRANSACTIONS") {
      return {
        intent: "CREATE_TRANSACTIONS",
        ...(retried.data.language ? { language: retried.data.language } : {}),
        transactions: retried.data.transactions,
      }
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

  if (typeof record.language === "string") {
    record.language = record.language.trim().toUpperCase()
  }

  if (Array.isArray(record.transactions)) {
    record.transactions = record.transactions.map((transaction) =>
      sanitizeTransactionFields(transaction),
    )
  }

  return sanitizeTransactionFields(record)
}

function sanitizeTransactionFields(value: unknown): unknown {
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

function isValidTransactionDate(value: unknown): value is string {
  return z.string().datetime().safeParse(value).success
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
