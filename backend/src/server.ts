import { buildApp } from "./app.js"
import { env } from "../config/env.js"
import { prisma } from "./db/prisma.js"

const app = buildApp()

async function start() {
  try {
    await prisma.$connect()

    await app.listen({
      port: env.PORT,
      host: "0.0.0.0",
    })

    app.log.info(`Paisa AI running on port ${env.PORT}`)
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
