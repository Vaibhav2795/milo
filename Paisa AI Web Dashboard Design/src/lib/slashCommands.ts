import type { GlyphName } from "../components/Glyph"

/**
 * The chat's slash commands, as the composer's menu offers them. The backend
 * answers each without the AI (see backend slash.ts, which /help lists too).
 */
export type SlashCommand = { command: string; what: string; icon: GlyphName; /** Shown greyed after the name: what can follow. */ more?: string }

export const SLASH_COMMANDS: SlashCommand[] = [
  { command: "/summary", what: "This month at a glance", icon: "chart" },
  { command: "/expenses", what: "What you spent this month", icon: "wallet", more: "food · last month" },
  { command: "/income", what: "What came in, or add it", icon: "income", more: "last month · 120000 Salary" },
  { command: "/transactions", what: "Your latest transactions", icon: "card" },
  { command: "/budgets", what: "Budgets and what's left", icon: "pie" },
  { command: "/goals", what: "Savings goals", icon: "target" },
  { command: "/subscriptions", what: "Repeating payments", icon: "repeat" },
  { command: "/rules", what: "Merchant rules", icon: "store" },
  { command: "/category", what: "Make your own category", icon: "plus", more: "Food and Supplements" },
  { command: "/insights", what: "What stands out this month", icon: "sparkle" },
  { command: "/help", what: "Everything Milo can do", icon: "sparkle" },
]

/**
 * While the box holds just "/" and a few letters, the commands that fit:
 * names that start with them first, then any that contain them.
 */
export function matchCommands(text: string): SlashCommand[] {
  const match = text.match(/^\/([a-z]*)$/i)
  if (!match) return []
  const query = match[1]!.toLowerCase()
  const starts = SLASH_COMMANDS.filter((item) => item.command.slice(1).startsWith(query))
  const contains = SLASH_COMMANDS.filter((item) => !starts.includes(item) && item.command.includes(query))
  return [...starts, ...contains]
}
