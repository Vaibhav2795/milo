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

  const correction = parseCorrection(text)

  if (correction) {
    return correction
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

function parseCorrection(text: string): RoutedIntent | null {
  const compact = text.trim().replace(/\s+/g, " ")

  if (/\b(?:budget|recurring|subscription|goals?)\b/i.test(compact)) {
    return null
  }

  const update = compact.match(
    /^(?:change|update|make)(?:\s+(?:my|the))? (.+?)(?:\s+transaction)?(?:\s+to)?\s+(?:₹|rs\.?)?\s*([\d,]+(?:\.\d{1,2})?)$/i,
  )

  if (update?.[1] && update[2]) {
    return {
      intent: "UPDATE_TRANSACTION",
      target: { merchant: cleanMerchant(update[1]) },
      changes: { amount: update[2].replace(/,/g, "") },
    }
  }

  const deletion = compact.match(/^(?:delete|remove)(?:\s+(?:my|the))? (.+?) transaction$/i)

  if (deletion?.[1]) {
    return {
      intent: "DELETE_TRANSACTION",
      target: { merchant: cleanMerchant(deletion[1]) },
    }
  }

  return null
}

function cleanMerchant(value: string) {
  return value.replace(/[.,]+$/g, "").trim()
}

function fromCommand(command: ParsedCommand): RoutedIntent {
  switch (command.type) {
    case "START":
      return { intent: "START" }

    case "SUMMARY":
      return { intent: "GET_SUMMARY" }

    case "TRANSACTIONS":
      return { intent: "GET_TRANSACTIONS" }

    case "INSIGHTS":
      return { intent: "GET_INSIGHTS" }

    case "GOALS":
      return { intent: "GET_GOALS", scope: "ACTIVE" }

    case "GOAL":
      if (!command.name) {
        return { intent: command.mode === "progress" ? "GET_GOAL_PROGRESS" : command.mode === "contributions" ? "GET_GOAL_CONTRIBUTIONS" : "GET_GOAL", goalName: null }
      }

      if (command.mode === "progress") {
        return { intent: "GET_GOAL_PROGRESS", goalName: command.name }
      }

      if (command.mode === "contributions") {
        return { intent: "GET_GOAL_CONTRIBUTIONS", goalName: command.name }
      }

      return { intent: "GET_GOAL", goalName: command.name }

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
