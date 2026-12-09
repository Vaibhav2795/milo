import { env } from "../../../config/env.js"
import type { InlineButton } from "./telegram-render.js"

interface TelegramApiResponse<T> {
  ok: boolean
  result?: T
  description?: string
}

interface TelegramWebhookInfo {
  url: string
  has_custom_certificate: boolean
  pending_update_count: number
  last_error_date?: number
  last_error_message?: string
}

export class TelegramClient {
  private readonly baseUrl = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}`

  private async request<T>(
    method: string,
    body?: Record<string, unknown>,
  ): Promise<T> {
    const response = await fetch(`${this.baseUrl}/${method}`, {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
      },

      body: body ? JSON.stringify(body) : undefined,
    })

    const data = (await response.json()) as TelegramApiResponse<T>

    if (!response.ok || !data.ok) {
      // Never include the request URL — it embeds TELEGRAM_BOT_TOKEN.
      throw new Error(
        data.description ?? `Telegram API request failed: ${method}`,
      )
    }

    return data.result as T
  }

  /** Plain text (no Markdown, so nothing in a merchant's name needs escaping), with optional buttons. */
  async sendMessage(chatId: number, text: string, buttons?: InlineButton[][]) {
    return this.request<{ message_id: number }>("sendMessage", {
      chat_id: chatId,
      text,
      ...(buttons && buttons.length > 0 && { reply_markup: { inline_keyboard: buttons } }),
    })
  }

  /** Rewrites a card after a button on it was tapped; no buttons removes them. */
  async editMessageText(chatId: number, messageId: number, text: string, buttons?: InlineButton[][]) {
    return this.request("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text,
      reply_markup: { inline_keyboard: buttons ?? [] },
    })
  }

  /** Stops the button's spinner; a short text shows as a toast. */
  async answerCallbackQuery(callbackQueryId: string, text?: string) {
    return this.request("answerCallbackQuery", {
      callback_query_id: callbackQueryId,
      ...(text && { text }),
    })
  }

  async setWebhook() {
    return this.request<boolean>("setWebhook", {
      url: env.TELEGRAM_WEBHOOK_URL,
      secret_token: env.TELEGRAM_WEBHOOK_SECRET,
      // Messages, and taps on the buttons under Milo's cards.
      allowed_updates: ["message", "callback_query"],
    })
  }

  async deleteWebhook() {
    return this.request<boolean>("deleteWebhook")
  }

  async getWebhookInfo() {
    return this.request<TelegramWebhookInfo>("getWebhookInfo")
  }
}
