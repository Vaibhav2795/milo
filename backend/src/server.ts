import { buildApp } from "./app.js"
import { env } from "../config/env.js"
import { prisma } from "./db/prisma.js"
import { setAiUsageSink } from "./modules/usage/ai-usage.js"
import { ensureBuiltInCategories } from "./modules/categories/built-in-categories.js"

const app = buildApp()

// Every AI call is written down with what it cost, for the admin page.
setAiUsageSink((entry) =>
  prisma.aiUsage.create({
    data: {
      userId: entry.userId,
      feature: entry.feature,
      provider: entry.provider,
      model: entry.model,
      inputTokens: entry.inputTokens,
      outputTokens: entry.outputTokens,
      audioSeconds: entry.audioSeconds,
      costUsd: entry.costUsd === null ? null : entry.costUsd.toFixed(8),
    },
  }),
)

async function start() {
  try {
    await prisma.$connect()

    // A fresh database (a new Railway deploy) gets the default categories
    // without a separate seed step.
    const made = await ensureBuiltInCategories(prisma)
    if (made > 0) app.log.info(`Created ${made} built-in categories`)

    await app.listen({
      port: env.PORT,
      host: "0.0.0.0",
    })

    app.log.info(`Milo running on port ${env.PORT}`)
  } catch (error) {
    app.log.error(error, "Failed to start server")

    await prisma.$disconnect()

    process.exit(1)
  }
}

async function shutdown() {
  app.log.info("Shutting down...")

  await app.close()
  await prisma.$disconnect()

  process.exit(0)
}

process.on("SIGINT", shutdown)
process.on("SIGTERM", shutdown)

void start()
