import { financialService, transactionService, userService } from "../index.js"
import { ChatMessageRepository } from "./chat-message.repository.js"
import { TelegramClient } from "./telegram.client.js"
import { parseCommand } from "./telegram.parser.js"
import type { TelegramMessage } from "./telegram.types.js"

export class TelegramHandler {
  constructor(
    private readonly telegramClient: TelegramClient,
    private readonly chatMessageRepository: ChatMessageRepository,
  ) {}

  async handleMessage(message: TelegramMessage): Promise<void> {
    // Only private chats are supported in the POC.
    if (message.chat.type !== "private") {
      if (message.chat.id) {
        await this.telegramClient.sendMessage(
          message.chat.id,
          "Paisa AI currently works only in private chats.",
        )
      }

      return
    }

    // Ignore messages without a Telegram user.
    if (!message.from) {
      return
    }

    // Ignore non-text messages.
    if (!message.text) {
      return
    }

    // Find or create our internal user.
    const user = await userService.getOrCreateTelegramUser({
      telegramUserId: String(message.from.id),
      firstName: message.from.first_name,
      lastName: message.from.last_name,
      telegramUsername: message.from.username,
    })

    // Persist the incoming Telegram message.
    // Duplicate (source, externalMessageId) means this message was already
    // handled — skip command processing to avoid double transactions/replies.
    const persisted = await this.chatMessageRepository.createUserMessage({
      userId: user.id,
      externalMessageId: String(message.message_id),
      content: message.text,
    })

    if (!persisted.created) {
      return
    }

    // Parse the deterministic POC command.
    const parsedCommand = parseCommand(message.text)

    const response = await this.processCommand(parsedCommand, user.id, message)

    // Persist the assistant response.
    await this.chatMessageRepository.createAssistantMessage({
      userId: user.id,
      content: response,
    })

    // Send the response back to Telegram.
    await this.telegramClient.sendMessage(message.chat.id, response)
  }

  private async processCommand(
    command: ReturnType<typeof parseCommand>,
    userId: string,
    message: TelegramMessage,
  ): Promise<string> {
    switch (command.type) {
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

      case "EXPENSE": {
        const transaction = await transactionService.createTransaction({
          userId,
          type: "EXPENSE",
          amount: command.amount,
          merchant: command.merchant,
          source: "TELEGRAM",
          sourceMessageId: String(message.message_id),
          rawInput: message.text,
          transactionDate: new Date(message.date * 1000),
        })

        return [
          `₹${transaction.amount.toString()} ${command.merchant} mein add kar diya 🍔`,
          "",
          `Category: ${transaction.category?.name ?? "Other"}`,
          "Type: Expense",
        ].join("\n")
      }

      case "INCOME": {
        const transaction = await transactionService.createTransaction({
          userId,
          type: "INCOME",
          amount: command.amount,
          merchant: command.merchant,
          source: "TELEGRAM",
          sourceMessageId: String(message.message_id),
          rawInput: message.text,
          transactionDate: new Date(message.date * 1000),
        })

        return [
          `₹${transaction.amount.toString()} income add kar diya 💰`,
          "",
          `Source: ${command.merchant}`,
          "Type: Income",
        ].join("\n")
      }

      case "TRANSFER": {
        const transaction = await transactionService.createTransaction({
          userId,
          type: "TRANSFER",
          amount: command.amount,
          merchant: command.merchant,
          source: "TELEGRAM",
          sourceMessageId: String(message.message_id),
          rawInput: message.text,
          transactionDate: new Date(message.date * 1000),
        })

        return [
          `₹${transaction.amount.toString()} transfer record kar diya.`,
          "",
          `To: ${command.merchant}`,
          "Type: Transfer",
        ].join("\n")
      }

      case "SUMMARY": {
        const now = new Date()

        const summary = await financialService.getMonthlySummary(
          userId,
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

      case "TRANSACTIONS": {
        const transactions = await financialService.getRecentTransactions(
          userId,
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
      default:
        return [
          "AI understanding isn't enabled yet.",
          "",
          "For now, try:",
          "/expense 450 Swiggy",
        ].join("\n")
    }
  }
}

function getMonthName(month: number): string {
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2024, month, 1)))
}
