import { z } from "zod"

import type { AIProvider } from "../ai/ai.provider.js"
import { parseMoneyAmount } from "../money/parse-money-amount.js"
import { REPLY_LANGUAGES } from "./language.js"

/**
 * The one AI call per message: works out the language, an English
 * restatement and what the user wants, in a single JSON object. Everything
 * after this is plain code.
 *
 * The system prompt is static (today's date goes in the user turn), so a
 * provider that caches prompt prefixes only pays for it once.
 */
export const UNDERSTAND_PROMPT = `You read one message sent to Milo, a personal-finance assistant in India. The user may write in English, Hinglish or an Indian language (Hindi, Bengali, Marathi, Telugu, Tamil, Gujarati, Urdu, Kannada, Odia, Malayalam), in its own script or in Latin letters.

Return one JSON object, no markdown:
{
 "language": "ENGLISH" | "HINGLISH" | "HINDI" | "BENGALI" | "MARATHI" | "TELUGU" | "TAMIL" | "GUJARATI" | "URDU" | "KANNADA" | "ODIA" | "MALAYALAM",
 "english": "<the message restated in short, plain English>",
 "kind": "add" | "edit" | "delete" | "ask" | "chat",
 "about": "transaction" | "budget" | "goal" | "saving" | "recurring" | "rule",
 "confidence": "high" | "low",
 "transactions": [{"type":"EXPENSE"|"INCOME"|"TRANSFER","amount":"<digits>","merchant":"<name or null>","date":"<YYYY-MM-DD or null>","note":"<or null>"}],
 "target": {"merchant":null,"amount":null,"date":null,"latest":false},
 "changes": {"type":null,"amount":null,"merchant":null,"category":null,"date":null},
 "budget": {"category":"<name>","amount":"<digits or null>"},
 "goal": {"name":"<name or null>","amount":"<digits or null>","date":"<YYYY-MM-DD or null>","status":"ACTIVE"|"COMPLETED"|"ARCHIVED"|null,"rename":null},
 "saving": {"goal":"<goal name or null>","amount":"<digits or null>","note":null},
 "recurring": {"name":"<merchant or what it is>","type":"EXPENSE"|"INCOME"|"TRANSFER","amount":"<digits or null>","category":null,"frequency":"DAILY"|"WEEKLY"|"MONTHLY"|"YEARLY","start":"<YYYY-MM-DD or null>","end":"<YYYY-MM-DD or null>","payments":<number of payments or null>,"active":true|false|null},
 "rule": {"merchant":"<name>","category":"<category or null>"},
 "question": {"topic":"summary"|"transactions"|"budgets"|"goals"|"recurring"|"rules"|"insights","merchant":null,"category":null,"goal":null,"type":null,"dateFrom":null,"dateTo":null,"minAmount":null,"maxAmount":null,"sortBy":null,"limit":null},
 "reply": "<only for kind chat: one short friendly sentence in the user's language>"
}
Include only the fields the kind and "about" need.

kind:
- add: something new. edit: change something that exists. delete: remove something. ask: a question about their money. chat: greetings, thanks, help or anything else; write "reply".

about (for add, edit and delete):
- transaction: money spent, received or sent once. One item per payment in "transactions". Spent/paid/bought = EXPENSE; salary/got/received = INCOME; sent/transferred to a person = TRANSFER. A company's receipt for the user's payment ("we've received Rs X against your Wi-Fi/bill/number", "thank you for your payment", "recharge successful") is EXPENSE, merchant = the company. Edits and deletes use "target" (which one; "last" sets latest true) and "changes". Giving something already recorded a new amount, date, category or name is kind edit, with target.merchant naming it: "salary 160000 kar do", "make salary 160000", "change swiggy to 500", "rent ka amount 20000 karo", "salary edit karna hai" (no changes yet). It is not a new transaction or a recurring payment. "add", "log", "got", "received" or "paid" with an amount is a new transaction (kind add), even for salary: "add salary as 152000" adds income.
- budget: a monthly limit for a category. Setting, raising or lowering it is add. "budget.category" is required.
- goal: something they're saving towards, with a target amount and optional date. Edit uses goal.name to say which goal; put a new name in goal.rename and new values in amount, date or status.
- saving: money put aside towards a goal ("I saved 20k for my bike"). Not an expense. "I spent 20k on a bike" is a transaction.
- recurring: a payment or income the message says repeats ("every month", "monthly", "weekly", "har mahine"). Salary, rent or an EMI without such words is a one-off transaction or an edit, not recurring. How long it runs: a count ("for 36 months", "60 EMIs", "24 installments left") goes in "payments", never turned into a date; an end ("till March 2028", "ends Dec 2027") goes in "end" (a month alone: its last day). Saying when an existing one ends ("car EMI ends in March 2028", "12 EMIs left on my car loan") is edit. Pausing or stopping it is edit with active false; resuming is active true; a new amount or next date is edit. recurring.name says which one.
- rule: always file a merchant under a category ("Remember Amazon as Shopping"). Forgetting a rule is delete.

ask: topic "summary" for totals or how the month is going; "transactions" to list or find transactions; "budgets" for budgets or what's left in one (set category); "goals" for goals or progress on one (set goal); "recurring" for subscriptions and repeating payments, and for when one ends or how many payments are left ("when will my car EMI complete?", "kitni EMI baaki hain": set merchant to its name; these are not goals); "rules" for merchant rules; "insights" for advice, "how am I doing" or "am I overspending". dateFrom/dateTo use today|yesterday|this_week|last_7_days|this_month|last_month|YYYY-MM-DD|YYYY-MM. sortBy is DATE_DESC|AMOUNT_DESC|null.

Categories: Food, Groceries, Transport, Fuel, Shopping, Bills, Rent, EMI, Entertainment, Travel, Healthcare, Fitness, Education, Family, Pets, Investment, Finance, Government, Salary, Other.
Amounts: digits only. 10k = 10000, 2.1 lakh = 210000, 1 crore = 10000000.
Dates: resolve words like yesterday, "20 Sept" or "by December" against today's date given with the message. "kal" alone is ambiguous (yesterday or tomorrow): use null and confidence low.
confidence is low when an amount, type, date or which-one is unclear, when you had to guess, or when the message could mean two things. Otherwise high.
Never invent an amount, a name or a merchant.`

const amount = z
  .union([z.string(), z.number()])
  .nullable()
  .optional()
  .transform((value) => (value === null || value === undefined ? null : parseMoneyAmount(value)))

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()
  .optional()
  .catch(null)
  .transform((value) => value ?? null)

const text = z
  .string()
  .nullable()
  .optional()
  .transform((value) => value?.trim() || null)

const txType = z.enum(["EXPENSE", "INCOME", "TRANSFER"])

const understandingSchema = z.object({
  language: z.enum(REPLY_LANGUAGES).catch("ENGLISH"),
  english: z.string().catch(""),
  kind: z.enum(["add", "edit", "delete", "ask", "chat"]).or(z.literal("other").transform(() => "chat" as const)),
  about: z.enum(["transaction", "budget", "goal", "saving", "recurring", "rule"]).catch("transaction"),
  confidence: z.enum(["high", "low"]).catch("low"),
  transactions: z
    .array(
      z.object({
        type: txType,
        amount,
        merchant: text,
        date,
        note: text,
      }),
    )
    .optional()
    .default([]),
  target: z
    .object({
      merchant: text,
      amount,
      date,
      latest: z.boolean().nullable().optional().transform(Boolean),
    })
    .optional(),
  changes: z
    .object({
      type: txType.nullable().optional().catch(null),
      amount,
      merchant: text,
      category: text,
      date,
    })
    .optional(),
  budget: z.object({ category: text, amount }).optional(),
  goal: z
    .object({
      name: text,
      amount,
      date,
      status: z.enum(["ACTIVE", "COMPLETED", "ARCHIVED"]).nullable().optional().catch(null),
      rename: text,
    })
    .optional(),
  saving: z.object({ goal: text, amount, note: text }).optional(),
  recurring: z
    .object({
      name: text,
      type: txType.catch("EXPENSE"),
      amount,
      category: text,
      frequency: z.enum(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"]).catch("MONTHLY"),
      start: date,
      end: date,
      // "36" or 36: a model may send either.
      payments: z
        .preprocess((value) => (typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : value), z.number().int().min(1).max(1200).nullable().optional())
        .catch(null)
        .transform((value) => value ?? null),
      active: z.boolean().nullable().optional().catch(null),
    })
    .optional(),
  rule: z.object({ merchant: text, category: text }).optional(),
  question: z
    .object({
      topic: z
        .enum(["summary", "transactions", "budgets", "goals", "recurring", "rules", "insights"])
        .catch("summary"),
      merchant: text,
      category: text,
      goal: text,
      type: txType.nullable().optional().catch(null),
      dateFrom: text,
      dateTo: text,
      minAmount: amount,
      maxAmount: amount,
      sortBy: z.enum(["DATE_DESC", "AMOUNT_DESC"]).nullable().optional().catch(null),
      limit: z.number().int().min(1).max(50).nullable().optional().catch(null),
    })
    .optional(),
  reply: text,
})

export type Understanding = z.infer<typeof understandingSchema>

export class Understander {
  constructor(private readonly provider: AIProvider) {}

  /** Null when the provider fails or answers with something unusable. */
  async understand(message: string, today: string): Promise<Understanding | null> {
    try {
      const raw = await this.provider.complete({
        system: UNDERSTAND_PROMPT,
        user: `Today is ${today}.\nMessage: ${message}`,
      })
      return parseUnderstanding(raw)
    } catch (error) {
      console.error("[assistant] understand failed:", error instanceof Error ? error.message : error)
      return null
    }
  }
}

export function parseUnderstanding(raw: string): Understanding | null {
  const json = raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, "")

  try {
    const parsed = understandingSchema.safeParse(JSON.parse(json))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}
