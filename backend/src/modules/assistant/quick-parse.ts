import { parseMoneyAmount } from "../money/parse-money-amount.js"

export type TransactionKind = "EXPENSE" | "INCOME" | "TRANSFER"

export type QuickTransaction = {
  type: TransactionKind
  amount: string
  merchant: string
  /** "today" | "yesterday", or null for "now". */
  day: "today" | "yesterday" | null
}

/**
 * Reads the everyday one-liners ("450 swiggy", "spent 200 on chai",
 * "swiggy pe 500") without calling the AI. Anything it isn't sure about
 * returns null and goes to the AI instead.
 */

const AMOUNT = String.raw`(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d{1,2})?\s*(?:k|lakhs?|lacs?)?)\b`
const NAME = String.raw`([a-z][a-z0-9&'.\-]*(?:\s+[a-z0-9&'.\-]+){0,3})`
// As few words as fit, so "add salary as 152000" leaves "as" to the connector.
const SHORT_NAME = String.raw`([a-z][a-z0-9&'.\-]*(?:\s+[a-z0-9&'.\-]+){0,3}?)`

type Pattern = { re: RegExp; type: TransactionKind; amount: number; name: number }

const PATTERNS: Pattern[] = [
  // add salary as 152000 · log rent 18000 · record bonus of 20k
  {
    re: new RegExp(String.raw`^(?:add|log|record|note)\s+(?:my\s+|a\s+)?${SHORT_NAME}\s+(?:(?:as|of|for|=|:)\s*)?${AMOUNT}$`, "i"),
    type: "EXPENSE",
    amount: 2,
    name: 1,
  },
  // add 450 swiggy · add 152000 as salary · log 200 for chai
  {
    re: new RegExp(String.raw`^(?:add|log|record|note)\s+${AMOUNT}\s+(?:as\s+|for\s+|on\s+|from\s+)?${NAME}$`, "i"),
    type: "EXPENSE",
    amount: 1,
    name: 2,
  },
  // spent 450 on swiggy · paid 1200 for petrol
  {
    re: new RegExp(String.raw`^(?:spent|spend|paid|pay)\s+${AMOUNT}\s+(?:on|for|at|to)\s+${NAME}$`, "i"),
    type: "EXPENSE",
    amount: 1,
    name: 2,
  },
  // spent on swiggy 450
  {
    re: new RegExp(String.raw`^(?:spent|paid)\s+(?:on|for|at)\s+${NAME}\s+${AMOUNT}$`, "i"),
    type: "EXPENSE",
    amount: 2,
    name: 1,
  },
  // got 50000 from salary · received 2000 from rahul
  {
    re: new RegExp(String.raw`^(?:got|received|earned)\s+${AMOUNT}\s+(?:from|as)\s+${NAME}$`, "i"),
    type: "INCOME",
    amount: 1,
    name: 2,
  },
  // sent 10000 to mom · transferred 500 to rahul
  {
    re: new RegExp(String.raw`^(?:sent|send|transferred|transfer)\s+${AMOUNT}\s+to\s+${NAME}$`, "i"),
    type: "TRANSFER",
    amount: 1,
    name: 2,
  },
  // swiggy pe 500 · swiggy mein 500 kharch kiye
  {
    re: new RegExp(
      String.raw`^${NAME}\s+(?:pe|par|mein|me)\s+${AMOUNT}(?:\s+(?:kharch\s+kiye|kharche|kharch|diye|de\s+diye|spent))?$`,
      "i",
    ),
    type: "EXPENSE",
    amount: 2,
    name: 1,
  },
  // 450 swiggy · 450 on swiggy
  {
    re: new RegExp(String.raw`^${AMOUNT}\s+(?:on\s+|for\s+|at\s+)?${NAME}$`, "i"),
    type: "EXPENSE",
    amount: 1,
    name: 2,
  },
  // swiggy 450 · chai 20
  {
    re: new RegExp(String.raw`^${NAME}\s+${AMOUNT}$`, "i"),
    type: "EXPENSE",
    amount: 2,
    name: 1,
  },
]

// A "name" containing one of these is a question or command, not a merchant.
const NOT_A_MERCHANT =
  /\b(?:how|what|when|why|which|show|list|delete|remove|change|update|edit|undo|budget|budgets|goal|goals|save|saved|saving|left|spent|total|summary|month|week|year|every|daily|weekly|monthly|yearly|kal|and|aur|ya|or)\b/i

const INCOME_NAMES = /^(?:salary|bonus|refund|cashback|interest|dividend|stipend)$/i

// "add salary as 152000" must not file a merchant called "Add Salary As".
const LEADING_VERB = /^(?:add|log|record|note|put|make|set)\b/i
const TRAILING_LINK = /\b(?:as|of|for|from|to|is|on|at|=)$/i

export function quickParse(input: string): QuickTransaction | null {
  let text = input.trim().replace(/\s+/g, " ").replace(/[.!]+$/, "")

  if (!text || text.length > 80 || /[?\n]/.test(text)) {
    return null
  }

  let day: QuickTransaction["day"] = null
  const dayMatch = text.match(/\s+(today|yesterday|aaj)$/i)

  if (dayMatch?.[1]) {
    day = dayMatch[1].toLowerCase() === "yesterday" ? "yesterday" : "today"
    text = text.slice(0, dayMatch.index)
  }

  for (const pattern of PATTERNS) {
    const match = text.match(pattern.re)
    const rawAmount = match?.[pattern.amount]
    const rawName = match?.[pattern.name]

    if (!rawAmount || !rawName) {
      continue
    }

    const name = rawName.trim()

    if (NOT_A_MERCHANT.test(name) || /^\d/.test(name) || LEADING_VERB.test(name) || TRAILING_LINK.test(name)) {
      return null
    }

    const amount = parseMoneyAmount(rawAmount)

    if (!amount || Number(amount) <= 0) {
      return null
    }

    const type = pattern.type === "EXPENSE" && INCOME_NAMES.test(name) ? "INCOME" : pattern.type

    return { type, amount, merchant: titleCase(name), day }
  }

  return null
}

function titleCase(value: string): string {
  return value.replace(/\b([a-z])/g, (letter) => letter.toUpperCase())
}

export type QuickBudget = { category: string; amount: string }

const BUDGET_PATTERNS = [
  // food budget 10000 · set my food budget to 10k · food budget is 8000 a month
  new RegExp(
    String.raw`^(?:set|make|change|increase|reduce|update)?\s*(?:my\s+|the\s+)?([a-z]+)\s+budget\s+(?:to\s+|of\s+|is\s+|as\s+|=\s*)?${AMOUNT}(?:\s+(?:a|per)\s+month|\s+monthly)?$`,
    "i",
  ),
  // budget food 10000 · budget for food 10000
  new RegExp(String.raw`^budget\s+(?:for\s+)?([a-z]+)\s+(?:to\s+|of\s+)?${AMOUNT}$`, "i"),
]

/** "food budget 10000" and friends, without the AI. The category is checked by the caller. */
export function quickBudget(input: string): QuickBudget | null {
  const text = input.trim().replace(/\s+/g, " ").replace(/[.!]+$/, "")
  for (const pattern of BUDGET_PATTERNS) {
    const match = text.match(pattern)
    if (!match?.[1] || !match[2]) continue
    const amount = parseMoneyAmount(match[2])
    return amount && Number(amount) > 0 ? { category: match[1], amount } : null
  }
  return null
}

export type QuickTopic = "summary" | "transactions" | "budgets" | "goals" | "recurring" | "rules" | "insights"

const TOPIC_WORDS: [RegExp, QuickTopic][] = [
  [/^(?:month(?:ly)?\s+)?summary$|^how(?:'s| is) my month(?: going)?$/, "summary"],
  [/^(?:recent\s+|last\s+)?transactions$/, "transactions"],
  [/^budgets?$/, "budgets"],
  [/^goals?$|^savings? goals?$/, "goals"],
  [/^subscriptions?$|^recurring(?: payments?| transactions?)?$/, "recurring"],
  [/^(?:merchant\s+)?rules$/, "rules"],
  [/^(?:any\s+)?insights$/, "insights"],
]

/** One-word questions ("goals", "show my budgets", "subscriptions?") answered without the AI. */
export function quickTopic(input: string): QuickTopic | null {
  const text = input
    .trim()
    .toLowerCase()
    .replace(/[?.!]+$/, "")
    .replace(/^(?:show|list|see|view)\s+(?:me\s+)?/, "")
    .replace(/^(?:all my|my|all)\s+/, "")
  return TOPIC_WORDS.find(([pattern]) => pattern.test(text))?.[1] ?? null
}

/**
 * Making a category, said plainly: "new category Food and Supplements", "I want
 * to create one category as Food and Suppliments", "Gym naam ki category banao".
 * Returns the name ("" when none was given), or null when it isn't that at all.
 * "Add Swiggy to Food" isn't this: the word "category" has to follow the verb.
 */
export function quickCategory(input: string): string | null {
  const text = input.replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "")
  const english = text.match(
    /^(?:.*?\b)?(?:create|make|add|start|set up|setup)\s+(?:a\s+|an\s+|one\s+|another\s+)?(?:new\s+|custom\s+|separate\s+|(?:my\s+)?own\s+)?category\b\s*(?:as|called|named|for|of|:|-|=)?\s*(.*)$/i,
  )
  const leading = text.match(/^(?:a\s+)?new\s+category\b\s*(?:as|called|named|for|:|-|=)?\s*(.*)$/i)
  const hinglish = text.match(/^(.+?)\s+(?:naam\s+ki\s+|name\s+ki\s+|ki\s+)?(?:ek\s+)?(?:nayi\s+|naya\s+|new\s+)?category\s+(?:banao|bana\s+do|banado|bana\s+dijiye|add\s+karo|create\s+karo)$/i)
  const hinglishFirst = text.match(/^(?:ek\s+)?(?:nayi\s+|naya\s+|new\s+)?category\s+(?:banao|bana\s+do|banado)\s*[:-]?\s*(.*)$/i)
  const found = english ?? leading ?? hinglishFirst
  const name = found ? found[1]! : hinglish ? hinglish[1]! : null
  if (name === null) return null
  return name
    .replace(/^["'“‘]+|["'”’]+$/g, "")
    .replace(/\s+(?:please|pls|plz)$/i, "")
    .trim()
}
