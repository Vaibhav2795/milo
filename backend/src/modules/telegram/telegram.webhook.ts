import { env } from "../../../config/env.js"
import { createAIParser } from "../ai/ai.factory.js"
import { allowanceService, chatMessageRepository, telegramUpdateRepository } from "../index.js"
import { TelegramClient } from "./telegram.client.js"
import { TelegramHandler } from "./telegram.handler.js"
import { createTelegramWebhook } from "./telegram.webhook.factory.js"

export { createTelegramWebhook } from "./telegram.webhook.factory.js"
export type { TelegramWebhookDeps } from "./telegram.webhook.factory.js"

const telegramClient = new TelegramClient()

const telegramHandler = new TelegramHandler(
  telegramClient,
  chatMessageRepository,
  createAIParser(),
  allowanceService,
)

export const telegramWebhook = createTelegramWebhook({
  webhookSecret: env.TELEGRAM_WEBHOOK_SECRET,
  telegramUpdateRepository,
  telegramHandler,
})
