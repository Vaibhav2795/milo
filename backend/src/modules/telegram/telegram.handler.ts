import { env } from "../../../config/env.js"
import type { AIParser } from "../ai/ai.parser.js"
import type { Allowance } from "../usage/allowance.service.js"
import { telegramLinkService, userService } from "../index.js"
import { fromTelegram } from "../chat/inbound-message.js"
import { processMessage } from "../chat/message-processor.js"
import { telegramAccountConnectionMessage } from "./telegram-connection.js"
import { parseLinkCommand } from "./telegram.parser.js"
import { ChatMessageRepository } from "./chat-message.repository.js"
import { TelegramClient } from "./telegram.client.js"
import type { TelegramMessage } from "./telegram.types.js"

export class TelegramHandler {
  constructor(
    private readonly telegramClient: TelegramClient,
    private readonly chatMessageRepository: ChatMessageRepository,
    private readonly aiParser: AIParser,
    private readonly allowance: Allowance | null = null,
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

    const linkCommand = parseLinkCommand(message.text)

    if (linkCommand) {
      const reply =
        linkCommand.kind === "invalid"
          ? "That linking code is invalid."
          : await telegramLinkService.replyForChallenge(linkCommand.token, {
              telegramUserId: String(message.from.id),
              telegramUsername: message.from.username,
              firstName: message.from.first_name,
              lastName: message.from.last_name,
            })

      await this.telegramClient.sendMessage(message.chat.id, reply)
      return
    }

    const user = await userService.resolveTelegramUser({
      telegramUserId: String(message.from.id),
      firstName: message.from.first_name,
      lastName: message.from.last_name,
      telegramUsername: message.from.username,
    })

    if (!user) {
      await this.telegramClient.sendMessage(
        message.chat.id,
        telegramAccountConnectionMessage(env.MILO_WEB_URL),
      )
      return
    }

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

    const response = await processMessage({
      userId: user.id,
      message: fromTelegram(message),
      aiParser: this.aiParser,
      allowance: this.allowance,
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
