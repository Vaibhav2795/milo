import { env } from "../../../config/env.js"
import { chatMessageRepository, telegramUpdateRepository } from "../index.js"
import { TelegramClient } from "./telegram.client.js"
import { TelegramHandler, type TelegramAssistant } from "./telegram.handler.js"
import { createTelegramWebhook } from "./telegram.webhook.factory.js"

export { createTelegramWebhook } from "./telegram.webhook.factory.js"
export type { TelegramWebhookDeps } from "./telegram.webhook.factory.js"

const telegramClient = new TelegramClient()

// The same assistant as the web chat, built on the first message: its
// dependencies load asynchronously, and importing this module stays cheap.
let assistant: Promise<TelegramAssistant> | null = null
function loadAssistant(): Promise<TelegramAssistant> {
  assistant ??= (async () => {
    const [{ Assistant }, { createAssistantDeps }] = await Promise.all([
      import("../assistant/assistant.js"),
      import("../assistant/deps.js"),
    ])
    return new Assistant(await createAssistantDeps())
  })()
  return assistant
}

const telegramHandler = new TelegramHandler(telegramClient, chatMessageRepository, loadAssistant)

export const telegramWebhook = createTelegramWebhook({
  webhookSecret: env.TELEGRAM_WEBHOOK_SECRET,
  telegramUpdateRepository,
  telegramHandler,
})
