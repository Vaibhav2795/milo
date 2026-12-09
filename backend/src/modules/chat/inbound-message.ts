import type { TelegramMessage } from "../telegram/telegram.types.js"

/**
 * A user message from any chat channel, reduced to what the intent pipeline
 * needs. `chatKey` scopes follow-up questions ("which one did you mean?") to
 * a single conversation.
 */
export type InboundMessage = {
  channel: "TELEGRAM" | "WEB"
  chatKey: string
  messageId: string
  text: string
  sentAt: Date
}

export function fromTelegram(message: TelegramMessage): InboundMessage {
  return {
    channel: "TELEGRAM",
    chatKey: String(message.chat.id),
    messageId: String(message.message_id),
    text: message.text ?? "",
    sentAt: new Date(message.date * 1000),
  }
}

export function toInbound(message: TelegramMessage | InboundMessage): InboundMessage {
  return "channel" in message ? message : fromTelegram(message)
}
