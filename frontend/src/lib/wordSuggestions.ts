import { SLASH_COMMANDS } from "./slashCommands"

/**
 * Milo's own word suggestions, shown in a slim row on the message box. A web
 * page can't add words to the keyboard's suggestion bar, so this does the job
 * for the words that matter here: commands, the person's categories, and
 * everyday money words.
 */
export type WordSuggestion =
  /** Runs a command straight away, free (no AI): "/goals". */
  | { kind: "command"; label: string; command: string }
  /** Finishes the word being typed: "groc" → "Groceries ". */
  | { kind: "word"; label: string; text: string }

const COMMON_WORDS = [
  "budget", "spent", "spend", "salary", "rent", "groceries", "food", "fuel", "petrol", "shopping",
  "travel", "bills", "electricity", "recharge", "insurance", "medicine", "savings", "investment",
  "emi", "loan", "subscription", "income", "expenses", "transactions", "goals", "insights",
  "summary", "month", "last month", "this month", "week", "today", "yesterday",
  "Swiggy", "Zomato", "Uber", "Ola", "Amazon", "Flipkart", "Netflix", "Spotify", "Blinkit", "Zepto",
]

/** The word being typed: letters at the very end of the text, after a space or the start. */
function currentWord(text: string): string | null {
  const match = text.match(/(?:^|\s)([\p{L}]{2,})$/u)
  return match ? match[1]! : null
}

export function suggestWords(text: string, categoryNames: string[] = [], max = 3): WordSuggestion[] {
  if (!text || text.startsWith("/")) return []
  const word = currentWord(text)
  if (!word) return []
  const query = word.toLowerCase()
  const out: WordSuggestion[] = []

  // A lone word that starts a command: offer the command, which needs no AI.
  if (text.trim() === word) {
    for (const item of SLASH_COMMANDS) {
      const name = item.command.slice(1)
      if (name !== "help" && name.startsWith(query)) out.push({ kind: "command", label: item.command, command: item.command })
    }
  }

  const before = text.slice(0, text.length - word.length)
  const seen = new Set<string>(out.map((item) => item.label.slice(1).toLowerCase()))
  // Their categories first: they're the words they'll use most.
  for (const candidate of [...categoryNames, ...COMMON_WORDS]) {
    if (out.length >= max) break
    const lower = candidate.toLowerCase()
    if (lower === query || !lower.startsWith(query) || seen.has(lower)) continue
    seen.add(lower)
    // Keep the person's capitalisation when they started with a capital.
    const shown = /^\p{Lu}/u.test(word) ? candidate[0]!.toUpperCase() + candidate.slice(1) : candidate
    out.push({ kind: "word", label: shown, text: `${before}${shown} ` })
  }
  return out.slice(0, max)
}
