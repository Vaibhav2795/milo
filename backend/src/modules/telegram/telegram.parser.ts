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
      type: "UNKNOWN"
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
