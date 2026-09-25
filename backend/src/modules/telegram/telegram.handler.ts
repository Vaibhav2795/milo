import type { AIParser } from "../ai/ai.parser.js"
import { preferencesService, userService } from "../index.js"
import { recordBankSmsTransaction } from "../transaction-input/bank-sms.service.js"
import { isNonTransactionalIciciSms } from "../transaction-input/icici-bank.parser.js"
import { parseBankSms } from "../transaction-input/bank-sms.registry.js"
import { ChatMessageRepository } from "./chat-message.repository.js"
import { handleIntent } from "./intent.handler.js"
import { applyPendingGoalChoice } from "./goal-replies.js"
import { applyPendingTransactionChoice } from "./transaction-correction.js"
import { resolveIntent } from "./message.router.js"
import { TelegramClient } from "./telegram.client.js"
import type { TelegramMessage } from "./telegram.types.js"

export class TelegramHandler {
  constructor(
    private readonly telegramClient: TelegramClient,
    private readonly chatMessageRepository: ChatMessageRepository,
    private readonly aiParser: AIParser,
  ) {}

  async handleMessage(message: TelegramMessage): Promise<void> {
    // Only private chats are supported in the POC.
    if (message.chat.type !== "private") {
      if (message.chat.id) {
        await this.telegramClient.sendMessage(
          message.chat.id,
          "Milo currently works only in private chats.",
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

    if (isNonTransactionalIciciSms(message.text)) {
      const preferences = await preferencesService.find(user.id)
      const response = creditCardPaymentReply(preferences?.language ?? "HINGLISH")

      await this.chatMessageRepository.createAssistantMessage({
        userId: user.id,
        content: response,
      })
      await this.telegramClient.sendMessage(message.chat.id, response)

      return
    }

    const parsedBankSms = parseBankSms(message.text)

    if (parsedBankSms) {
      const response = await recordBankSmsTransaction({
        userId: user.id,
        message,
        parsed: parsedBankSms,
      })

      await this.chatMessageRepository.createAssistantMessage({
        userId: user.id,
        content: response,
      })

      await this.telegramClient.sendMessage(message.chat.id, response)

      return
    }

    const choice = await applyPendingTransactionChoice(
      user.id,
      String(message.chat.id),
      message.text,
    )

    if (choice) {
      await this.chatMessageRepository.createAssistantMessage({
        userId: user.id,
        content: choice,
      })
      await this.telegramClient.sendMessage(message.chat.id, choice)

      return
    }

    const goalChoice = await applyPendingGoalChoice(
      user.id,
      String(message.chat.id),
      message.text,
    )

    if (goalChoice) {
      await this.chatMessageRepository.createAssistantMessage({
        userId: user.id,
        content: goalChoice,
      })
      await this.telegramClient.sendMessage(message.chat.id, goalChoice)

      return
    }

    const intent = await resolveIntent(message.text, (text) =>
      this.aiParser.parse(text),
    )

    if ("language" in intent && intent.language) {
      await userService.updatePreferredLanguage(user.id, intent.language)
    }

    const response = await handleIntent(intent, {
      userId: user.id,
      message,
      aiEnabled: this.aiParser.enabled,
    })

    // Persist the assistant response.
    await this.chatMessageRepository.createAssistantMessage({
      userId: user.id,
      content: response,
    })

    // Send the response back to Telegram.
    await this.telegramClient.sendMessage(message.chat.id, response)
  }
}

function creditCardPaymentReply(language: "ENGLISH" | "HINDI" | "HINGLISH") {
  if (language === "HINDI") {
    return "यह क्रेडिट कार्ड बिल भुगतान लग रहा है, इसलिए मैंने इसे आय के रूप में दर्ज नहीं किया।"
  }

  if (language === "ENGLISH") {
    return "This looks like a credit-card bill payment, so I didn't record it as income."
  }

  return "Ye credit card bill payment lag raha hai, isliye maine ise transaction ke roop mein record nahi kiya."
}
