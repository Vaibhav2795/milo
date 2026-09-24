import type { AIParser } from "../ai/ai.parser.js"
import { userService } from "../index.js"
import { ChatMessageRepository } from "./chat-message.repository.js"
import { handleIntent } from "./intent.handler.js"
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
