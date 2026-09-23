import { categoryService, financialService, transactionService } from "../index.js"
import type { CreateTransactionIntent } from "../ai/ai.types.js"
import { inferCategorySlug } from "../categories/category.inference.js"
import type { RoutedIntent } from "./message.router.js"
import type { TelegramMessage } from "./telegram.types.js"

export async function handleIntent(
  intent: RoutedIntent,
  context: {
    userId: string
    message: TelegramMessage
    aiEnabled: boolean
  },
): Promise<string> {
  switch (intent.intent) {
    case "START":
      return [
        "Hi! I'm Paisa AI 👋",
        "",
        "For now I'm running in POC mode.",
        "",
        "Try:",
        "/expense 450 Swiggy",
        "/income 210000 Salary",
        "/transfer 10000 Mom",
        "/summary",
        "/transactions",
      ].join("\n")

    case "CREATE_TRANSACTION":
      return createTransactionReply(intent, context.userId, context.message)

    case "GET_SUMMARY": {
      const now = new Date()

      const summary = await financialService.getMonthlySummary(
        context.userId,
        now.getUTCFullYear(),
        now.getUTCMonth() + 1,
      )

      return [
        `${getMonthName(now.getUTCMonth())} ka summary:`,
        "",
        `Income: ₹${summary.income.toString()}`,
        `Expenses: ₹${summary.expenses.toString()}`,
        `Transfers: ₹${summary.transfers.toString()}`,
        `Savings: ₹${summary.netSavings.toString()}`,
      ].join("\n")
    }

    case "GET_TRANSACTIONS": {
      const transactions = await financialService.getRecentTransactions(
        context.userId,
        10,
      )

      if (transactions.length === 0) {
        return "Abhi koi transactions nahi hain."
      }

      const lines = transactions.map((transaction) => {
        const sign =
          transaction.type === "EXPENSE"
            ? "-"
            : transaction.type === "INCOME"
              ? "+"
              : "→"

        const merchant = transaction.merchant ?? "Unknown"

        return `${sign} ₹${transaction.amount.toString()} ${merchant}`
      })

      return ["Recent transactions:", "", ...lines].join("\n")
    }

    case "UNKNOWN":
      return unknownReply(intent.source, context.aiEnabled)
  }
}

async function createTransactionReply(
  intent: CreateTransactionIntent,
  userId: string,
  message: TelegramMessage,
): Promise<string> {
  const merchant = intent.merchant?.trim() || null
  const category = await categoryService.getCategoryBySlug(
    inferCategorySlug(merchant),
  )

  const transaction = await transactionService.createTransaction({
    userId,
    type: intent.type,
    amount: intent.amount,
    merchant,
    currency: intent.currency,
    categoryId: category?.id ?? null,
    source: "TELEGRAM",
    sourceMessageId: String(message.message_id),
    rawInput: message.text,
    transactionDate: resolveTransactionDate(intent, message),
  })

  const label = merchant ?? "Unknown"

  if (intent.type === "INCOME") {
    return [
      `₹${transaction.amount.toString()} income add kar diya 💰`,
      "",
      `Source: ${label}`,
      "Type: Income",
    ].join("\n")
  }

  if (intent.type === "TRANSFER") {
    return [
      `₹${transaction.amount.toString()} transfer record kar diya.`,
      "",
      `To: ${label}`,
      "Type: Transfer",
    ].join("\n")
  }

  return [
    `₹${transaction.amount.toString()} ${label} mein add kar diya ${categoryEmoji(transaction.category?.name)}`,
    "",
    `Category: ${transaction.category?.name ?? "Other"}`,
    "Type: Expense",
  ].join("\n")
}

function categoryEmoji(categoryName: string | null | undefined): string {
  switch (categoryName) {
    case "Food":
      return "🍔"
    case "Groceries":
      return "🛒"
    case "Transport":
      return "🚕"
    case "Fuel":
      return "⛽"
    case "Shopping":
      return "🛍️"
    case "Bills":
      return "💡"
    case "Entertainment":
      return "🎬"
    case "Travel":
      return "✈️"
    case "Healthcare":
      return "🏥"
    case "EMI":
      return "🏦"
    case "Investment":
      return "📈"
    case "Family":
      return "👨‍👩‍👦"
    case "Salary":
      return "💰"
    case "Other":
    default:
      return "💸"
  }
}

function resolveTransactionDate(
  intent: CreateTransactionIntent,
  message: TelegramMessage,
): Date {
  if (!intent.transactionDate) {
    return new Date(message.date * 1000)
  }

  return new Date(intent.transactionDate)
}

function unknownReply(source: "command" | "ai", aiEnabled: boolean): string {
  if (source === "command") {
    return [
      "I didn't recognize that command.",
      "",
      "Try:",
      "/expense 450 Swiggy",
      "/income 210000 Salary",
      "/transfer 10000 Mom",
      "/summary",
      "/transactions",
    ].join("\n")
  }

  if (!aiEnabled) {
    return [
      "AI understanding isn't enabled yet.",
      "",
      "For now, try:",
      "/expense 450 Swiggy",
    ].join("\n")
  }

  return [
    "I didn't understand that.",
    "",
    "Try:",
    "/expense 450 Swiggy",
    'or say "spent 450 on Swiggy"',
  ].join("\n")
}

function getMonthName(month: number): string {
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2024, month, 1)))
}
