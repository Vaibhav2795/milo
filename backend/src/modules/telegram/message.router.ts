import type { FinancialIntentResult } from "../ai/ai.types.js"
import { isKnownCommand, parseCommand, type ParsedCommand } from "./telegram.parser.js"

export type RoutedIntent =
  | { intent: "START" }
  | { intent: "UNKNOWN"; source: "command" | "ai" }
  | Exclude<FinancialIntentResult, { intent: "UNKNOWN" }>

export async function resolveIntent(
  text: string,
  parseNaturalLanguage: (text: string) => Promise<FinancialIntentResult>,
): Promise<RoutedIntent> {
  if (isKnownCommand(text)) {
    return fromCommand(parseCommand(text))
  }

  const parsed = await parseNaturalLanguage(text)

  if (parsed.intent === "UNKNOWN") {
    return {
      intent: "UNKNOWN",
      source: "ai",
    }
  }

  return parsed
}

function fromCommand(command: ParsedCommand): RoutedIntent {
  switch (command.type) {
    case "START":
      return { intent: "START" }

    case "SUMMARY":
      return { intent: "GET_SUMMARY" }

    case "TRANSACTIONS":
      return { intent: "GET_TRANSACTIONS" }

    case "EXPENSE":
    case "INCOME":
    case "TRANSFER":
      return {
        intent: "CREATE_TRANSACTION",
        type: command.type,
        amount: command.amount,
        merchant: command.merchant,
        currency: "INR",
        transactionDate: null,
      }

    case "UNKNOWN":
      return {
        intent: "UNKNOWN",
        source: "command",
      }
  }
}
