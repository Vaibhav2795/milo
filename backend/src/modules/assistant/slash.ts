import { parseMoneyAmount } from "../money/parse-money-amount.js"
import type { QuickTopic } from "./quick-parse.js"

/**
 * Slash commands for the web chat: "/expenses", "/goals", "/expenses food last
 * month". Each maps straight to an answer, so none of them needs the AI. The
 * add commands ("/expense 450 Swiggy") and Telegram's "/start", "/goal …" and
 * "/link" are left to the older command parser.
 */

export type Period = "today" | "yesterday" | "this_week" | "last_7_days" | "this_month" | "last_month"

export type SlashCommand =
  /** "/goals" shows them; "/goals which is closest?" asks about them (the query, as typed). */
  | { kind: "topic"; topic: Exclude<QuickTopic, "transactions">; query?: string }
  | {
      kind: "transactions"
      type: "EXPENSE" | "INCOME" | null
      period: Period | null
      /** What's left after the period: a category or a merchant. */
      filter: string | null
    }
  /** "/income 120000", "/expense 450 Swiggy", "/transfer 5000 Mom": adds one. The name may be left out. */
  | { kind: "add"; type: "EXPENSE" | "INCOME" | "TRANSFER"; amount: string | null; name: string | null }
  /** "/category Food and Supplements" makes one; "/category" or "/categories" lists the user's own. */
  | { kind: "category"; name: string | null }
  | { kind: "help" }
  | { kind: "unknown"; name: string }

const TOPICS: Record<string, Exclude<QuickTopic, "transactions">> = {
  summary: "summary",
  month: "summary",
  budgets: "budgets",
  budget: "budgets",
  goals: "goals",
  subscriptions: "recurring",
  recurring: "recurring",
  rules: "rules",
  insights: "insights",
}

const TRANSACTIONS: Record<string, "EXPENSE" | "INCOME" | null> = {
  expenses: "EXPENSE",
  expense: "EXPENSE",
  spent: "EXPENSE",
  spending: "EXPENSE",
  income: "INCOME",
  transactions: null,
  recent: null,
}

/** Left to the older parser: Telegram's own commands. */
const LEGACY = new Set(["start", "goal", "link"])

/** Commands that add a transaction when an amount follows. */
const ADDS: Record<string, "EXPENSE" | "INCOME" | "TRANSFER"> = {
  expense: "EXPENSE",
  expenses: "EXPENSE",
  spent: "EXPENSE",
  income: "INCOME",
  transfer: "TRANSFER",
  sent: "TRANSFER",
}

/** An amount as people type it: 450, 1,20,000, ₹999.50, 120k, 1.2L, 2 lakh. */
const AMOUNT = /^₹?\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d{1,2})?(?:\s*(?:k|l|lakhs?|lacs?|thousand))?(?=\s|$)/i

const PERIODS: [RegExp, Period][] = [
  [/^today$/, "today"],
  [/^yesterday$/, "yesterday"],
  [/^(?:this )?week$/, "this_week"],
  [/^last (?:7|seven) days$/, "last_7_days"],
  [/^(?:this )?month$/, "this_month"],
  [/^last month$/, "last_month"],
]

export function parseSlash(input: string): SlashCommand | null {
  const match = input.trim().match(/^\/([a-z]+)(?:@[a-z0-9_]+)?(?:\s+(.*))?$/i)
  if (!match) return null
  const name = match[1]!.toLowerCase()
  const rest = (match[2] ?? "").trim().toLowerCase().replace(/\s+/g, " ")

  if (LEGACY.has(name)) return null

  // "/income 120000" or "/expense 450 Swiggy" adds one; "/income" or "/income last month" lists them.
  if (Object.hasOwn(ADDS, name)) {
    const original = (match[2] ?? "").trim().replace(/\s+/g, " ")
    const amount = original.match(AMOUNT)
    if (amount) {
      const label = original.slice(amount[0].length).trim()
      return { kind: "add", type: ADDS[name]!, amount: parseMoneyAmount(amount[0]), name: label || null }
    }
    // "/transfer" alone: an empty card to fill in. "/expense" alone lists, like "/expenses".
    if (name === "transfer" || name === "sent") return { kind: "add", type: "TRANSFER", amount: null, name: original || null }
  }
  if (name === "help" || name === "commands") return { kind: "help" }
  if (name === "category" || name === "categories") {
    const label = (match[2] ?? "").replace(/\s+/g, " ").trim()
    return { kind: "category", name: name === "category" && label ? label : null }
  }
  if (Object.hasOwn(TOPICS, name)) {
    const query = (match[2] ?? "").replace(/\s+/g, " ").trim()
    return query ? { kind: "topic", topic: TOPICS[name]!, query } : { kind: "topic", topic: TOPICS[name]! }
  }

  if (Object.hasOwn(TRANSACTIONS, name)) {
    const { period, filter } = splitPeriod(rest)
    // Spending and income are about a stretch of time: this month unless said otherwise.
    const type = TRANSACTIONS[name]!
    return { kind: "transactions", type, period: period ?? (type ? "this_month" : null), filter }
  }

  return { kind: "unknown", name }
}

/** "food last month" → period last_month, filter "food". The period may come first or last. */
function splitPeriod(rest: string): { period: Period | null; filter: string | null } {
  if (!rest) return { period: null, filter: null }
  const words = rest.split(" ")
  for (let size = Math.min(3, words.length); size > 0; size--) {
    for (const [from, to] of [
      [words.length - size, words.length],
      [0, size],
    ] as const) {
      const phrase = words.slice(from, to).join(" ")
      const period = PERIODS.find(([pattern]) => pattern.test(phrase))?.[1]
      if (period) {
        const filter = [...words.slice(0, from), ...words.slice(to)].join(" ").trim()
        return { period, filter: filter || null }
      }
    }
  }
  return { period: null, filter: rest }
}

/** What the web chat's command menu offers; /help lists the same. */
export const SLASH_HELP: { command: string; what: string }[] = [
  { command: "/summary", what: "This month at a glance" },
  { command: "/expenses", what: "What you spent this month (try /expenses food last month)" },
  { command: "/income", what: "What came in this month; /income 120000 Salary adds it" },
  { command: "/expense", what: "Add one: /expense 450 Swiggy" },
  { command: "/transfer", what: "Add one: /transfer 5000 Mom" },
  { command: "/transactions", what: "Your latest transactions" },
  { command: "/budgets", what: "Budgets and what's left" },
  { command: "/goals", what: "Savings goals" },
  { command: "/subscriptions", what: "Repeating payments" },
  { command: "/rules", what: "Merchant rules" },
  { command: "/category", what: "Make your own category: /category Food and Supplements" },
  { command: "/insights", what: "What stands out this month" },
]
