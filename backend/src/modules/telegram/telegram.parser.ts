const KNOWN_COMMANDS = new Set([
  "start",
  "expense",
  "income",
  "transfer",
  "summary",
  "transactions",
  "insights",
  "goals",
  "goal",
  "link",
])

export function isKnownCommand(input: string): boolean {
  const match = input.trim().match(/^\/([a-z]+)(?:@[a-z0-9_]+)?(?:\s|$)/i)
  const name = match?.[1]?.toLowerCase()

  if (!name) {
    return false
  }

  return KNOWN_COMMANDS.has(name)
}

export type ParsedCommand =
  | {
      type: "START"
    }
  | {
      type: "EXPENSE"
      amount: string
      merchant: string
    }
  | {
      type: "INCOME"
      amount: string
      merchant: string
    }
  | {
      type: "TRANSFER"
      amount: string
      merchant: string
    }
  | {
      type: "SUMMARY"
    }
  | {
      type: "TRANSACTIONS"
    }
  | {
      type: "INSIGHTS"
    }
  | {
      type: "GOALS"
    }
  | {
      type: "GOAL"
      mode: "show" | "progress" | "contributions"
      name: string | null
    }
  | {
      type: "UNKNOWN"
    }

export type ParsedLinkCommand = { kind: "token"; token: string } | { kind: "invalid" }

export function parseLinkCommand(input: string): ParsedLinkCommand | null {
  const match = input.trim().match(/^\/link(?:@[a-z0-9_]+)?(?:\s+(\S+))?\s*$/i)

  if (!match) {
    return null
  }

  const token = match[1]

  if (!token) {
    return { kind: "invalid" }
  }

  return { kind: "token", token }
}

export function parseCommand(input: string): ParsedCommand {
  const text = input.trim()

  if (text === "/start") {
    return {
      type: "START",
    }
  }

  if (text === "/summary") {
    return {
      type: "SUMMARY",
    }
  }

  if (text === "/transactions") {
    return {
      type: "TRANSACTIONS",
    }
  }

  if (text === "/insights") {
    return {
      type: "INSIGHTS",
    }
  }

  if (text === "/goals") {
    return { type: "GOALS" }
  }

  const goalCommand = text.match(/^\/goal(?:@[a-z0-9_]+)?(?:\s+(.*))?$/i)

  if (goalCommand) {
    const rest = goalCommand[1]?.trim() ?? ""

    if (!rest) {
      return { type: "GOAL", mode: "show", name: null }
    }

    const progress = rest.match(/^progress(?:\s+(.*))?$/i)
    if (progress) {
      return { type: "GOAL", mode: "progress", name: progress[1]?.trim() || null }
    }

    const contributions = rest.match(/^contributions(?:\s+(.*))?$/i)
    if (contributions) {
      return { type: "GOAL", mode: "contributions", name: contributions[1]?.trim() || null }
    }

    return { type: "GOAL", mode: "show", name: rest }
  }

  const match = text.match(
    /^\/(expense|income|transfer)\s+([0-9]+(?:\.[0-9]+)?)\s+(.+)$/i,
  )

  if (!match) {
    return {
      type: "UNKNOWN",
    }
  }

  const [, command, amount, merchant] = match

  if (!command || !amount || !merchant) {
    return {
      type: "UNKNOWN",
    }
  }

  const normalizedCommand = command.toLowerCase()

  if (normalizedCommand === "expense") {
    return {
      type: "EXPENSE",
      amount,
      merchant: merchant.trim(),
    }
  }

  if (normalizedCommand === "income") {
    return {
      type: "INCOME",
      amount,
      merchant: merchant.trim(),
    }
  }

  return {
    type: "TRANSFER",
    amount,
    merchant: merchant.trim(),
  }
}
