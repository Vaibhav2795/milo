import { env } from "../../../config/env.js"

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

  async sendMessage(chatId: number, text: string) {
    return this.request("sendMessage", {
      chat_id: chatId,
      text,
    })
  }

  async setWebhook() {
    return this.request<boolean>("setWebhook", {
      url: env.TELEGRAM_WEBHOOK_URL,
      secret_token: env.TELEGRAM_WEBHOOK_SECRET,
      allowed_updates: ["message"],
    })
  }

  async deleteWebhook() {
    return this.request<boolean>("deleteWebhook")
  }

  async getWebhookInfo() {
    return this.request<TelegramWebhookInfo>("getWebhookInfo")
  }
}
