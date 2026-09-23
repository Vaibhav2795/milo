import type { FastifyPluginAsync } from "fastify"

import { telegramWebhook } from "../modules/telegram/telegram.webhook.js"

export const telegramWebhookRoute: FastifyPluginAsync = async (app) => {
  app.post("/api/webhooks/telegram", telegramWebhook)
}
