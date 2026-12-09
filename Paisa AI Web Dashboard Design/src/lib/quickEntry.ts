import type { TransactionKind } from "../types/chat"

/**
 * The everyday one-liners Milo saves without the AI ("450 swiggy", "spent 200
 * on chai", "swiggy pe 500"), read here too so the row can show the moment
 * the message is sent instead of after the round trip.
 *
 * A copy of the server's quickParse (backend/src/modules/assistant/quick-parse.ts):
 * keep the two in step. If they ever disagree, nothing breaks: the server's
 * card simply replaces this preview.
 */

export type QuickEntry = {
  type: TransactionKind
  amount: string
  merchant: string
  day: "today" | "yesterday" | null
}

/** Above this the server asks before saving (AUTO_SAVE_LIMIT in assistant.ts). */
export const AUTO_SAVE_LIMIT = 50_000

const AMOUNT = String.raw`(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d{1,2})?\s*(?:k|lakhs?|lacs?)?)\b`
const NAME = String.raw`([a-z][a-z0-9&'.\-]*(?:\s+[a-z0-9&'.\-]+){0,3})`

type Pattern = { re: RegExp; type: TransactionKind; amount: number; name: number }

const PATTERNS: Pattern[] = [
  { re: new RegExp(String.raw`^(?:spent|spend|paid|pay)\s+${AMOUNT}\s+(?:on|for|at|to)\s+${NAME}$`, "i"), type: "EXPENSE", amount: 1, name: 2 },
  { re: new RegExp(String.raw`^(?:spent|paid)\s+(?:on|for|at)\s+${NAME}\s+${AMOUNT}$`, "i"), type: "EXPENSE", amount: 2, name: 1 },
  { re: new RegExp(String.raw`^(?:got|received|earned)\s+${AMOUNT}\s+(?:from|as)\s+${NAME}$`, "i"), type: "INCOME", amount: 1, name: 2 },
  { re: new RegExp(String.raw`^(?:sent|send|transferred|transfer)\s+${AMOUNT}\s+to\s+${NAME}$`, "i"), type: "TRANSFER", amount: 1, name: 2 },
  {
    re: new RegExp(String.raw`^${NAME}\s+(?:pe|par|mein|me)\s+${AMOUNT}(?:\s+(?:kharch\s+kiye|kharche|kharch|diye|de\s+diye|spent))?$`, "i"),
    type: "EXPENSE",
    amount: 2,
    name: 1,
  },
  { re: new RegExp(String.raw`^${AMOUNT}\s+(?:on\s+|for\s+|at\s+)?${NAME}$`, "i"), type: "EXPENSE", amount: 1, name: 2 },
  { re: new RegExp(String.raw`^${NAME}\s+${AMOUNT}$`, "i"), type: "EXPENSE", amount: 2, name: 1 },
]

const NOT_A_MERCHANT =
  /\b(?:how|what|when|why|which|show|list|delete|remove|change|update|edit|undo|budget|budgets|goal|goals|save|saved|saving|left|spent|total|summary|month|week|year|every|daily|weekly|monthly|yearly|kal|and|aur|ya|or)\b/i

const INCOME_NAMES = /^(?:salary|bonus|refund|cashback|interest|dividend|stipend)$/i

export function quickEntry(input: string): QuickEntry | null {
  let text = input.trim().replace(/\s+/g, " ").replace(/[.!]+$/, "")
  if (!text || text.length > 80 || /[?\n]/.test(text) || text.startsWith("/")) return null

  let day: QuickEntry["day"] = null
  const dayMatch = text.match(/\s+(today|yesterday|aaj)$/i)
  if (dayMatch?.[1]) {
    day = dayMatch[1].toLowerCase() === "yesterday" ? "yesterday" : "today"
    text = text.slice(0, dayMatch.index)
  }

  for (const pattern of PATTERNS) {
    const match = text.match(pattern.re)
    const rawAmount = match?.[pattern.amount]
    const rawName = match?.[pattern.name]
    if (!rawAmount || !rawName) continue

    const name = rawName.trim()
    if (NOT_A_MERCHANT.test(name) || /^\d/.test(name)) return null
    const amount = moneyAmount(rawAmount)
    if (!amount || !(Number(amount) > 0)) return null

    const type = pattern.type === "EXPENSE" && INCOME_NAMES.test(name) ? "INCOME" : pattern.type
    return { type, amount, merchant: name.replace(/\b([a-z])/g, (letter) => letter.toUpperCase()), day }
  }
  return null
}

/** Will Milo save this straight away? Then its row can show now, marked "Saving…". */
export function instantEntry(input: string): QuickEntry | null {
  const entry = quickEntry(input)
  return entry && Number(entry.amount) <= AUTO_SAVE_LIMIT ? entry : null
}

const MULTIPLIERS: [RegExp, number][] = [
  [/(\d+(?:\.\d+)?)\s*(?:lakhs?|lacs?)/i, 1e5],
  [/(\d+(?:\.\d+)?)\s*k\b/i, 1e3],
]

function moneyAmount(text: string): string | null {
  for (const [pattern, factor] of MULTIPLIERS) {
    const match = text.match(pattern)
    if (match?.[1]) return String(Math.round(Number(match[1]) * factor))
  }
  const plain = text.match(/(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?/)
  if (!plain?.[1]) return null
  const whole = plain[1].replace(/,/g, "").replace(/^0+(?=\d)/, "")
  return plain[2] ? `${whole}.${plain[2]}` : whole
}
