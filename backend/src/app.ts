import Fastify from "fastify"
import cors from "@fastify/cors"
import helmet from "@fastify/helmet"
import rateLimit from "@fastify/rate-limit"

import { healthRoute } from "./routes/health.route.js"
import { telegramWebhookRoute } from "./routes/telegram-webhook.route.js"
import { transactionsRoute } from "./routes/transactions.route.js"
import { financialRoute } from "./routes/financial.route.js"
import { budgetsRoute } from "./routes/budgets.route.js"
import { goalsRoute } from "./routes/goals.route.js"
import { dashboardRoute } from "./routes/dashboard.route.js"
import { preferencesRoute } from "./routes/preferences.route.js"
import { categoriesRoute } from "./routes/categories.route.js"
import { recurringTransactionsRoute } from "./routes/recurring-transactions.route.js"

export function buildApp() {
  const isTest = process.env.NODE_ENV === "test"

  const app = Fastify({
    logger: isTest
      ? false
      : {
          level: process.env.NODE_ENV === "production" ? "info" : "debug",
          redact: {
            paths: [
              "req.headers[\"x-telegram-bot-api-secret-token\"]",
              "req.headers.authorization",
              "TELEGRAM_BOT_TOKEN",
              "TELEGRAM_WEBHOOK_SECRET",
              "DATABASE_URL",
              "OPENAI_API_KEY",
              "DEEPSEEK_API_KEY",
              "GEMINI_API_KEY",
              "*.TELEGRAM_BOT_TOKEN",
              "*.TELEGRAM_WEBHOOK_SECRET",
              "*.DATABASE_URL",
              "*.OPENAI_API_KEY",
              "*.DEEPSEEK_API_KEY",
              "*.GEMINI_API_KEY",
            ],
            censor: "[Redacted]",
          },
        },
  })

  app.register(helmet)

  app.register(cors, {
    origin: true,
  })

  app.register(rateLimit, {
    max: 100,
    timeWindow: "1 minute",
  })

  app.register(healthRoute)
  app.register(telegramWebhookRoute)
  app.register(transactionsRoute)
  app.register(financialRoute)
  app.register(budgetsRoute)
  app.register(goalsRoute)
  app.register(dashboardRoute)
  app.register(preferencesRoute)
  app.register(categoriesRoute)
  app.register(recurringTransactionsRoute)

  app.setErrorHandler((error: unknown, request, reply) => {
    request.log.error(
      {
        err: error,
      },
      "Unhandled request error",
    )

    if (isObject(error) && "validation" in error && error.validation) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid request",
        },
      })
    }

    const statusCode =
      isObject(error) &&
      typeof error.statusCode === "number" &&
      error.statusCode >= 400 &&
      error.statusCode < 500
        ? error.statusCode
        : 500

    if (statusCode === 500) {
      return reply.status(500).send({
        error: {
          code: "INTERNAL_ERROR",
          message: "Internal server error",
        },
      })
    }

    return reply.status(statusCode).send({
      error: {
        code: "REQUEST_ERROR",
        message: "Request could not be completed",
      },
    })
  })

  return app
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}
