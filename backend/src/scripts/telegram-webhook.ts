import { TelegramClient } from "../modules/telegram/telegram.client.js"

async function main() {
  const command = process.argv[2]

  const telegramClient = new TelegramClient()

  try {
    switch (command) {
      case "set": {
        await telegramClient.setWebhook()

        const info = await telegramClient.getWebhookInfo()

        console.log("Telegram webhook configured.")
        printWebhookInfo(info)

        break
      }

      case "delete": {
        await telegramClient.deleteWebhook()

        console.log("Telegram webhook deleted successfully.")

        break
      }

      case "status": {
        const info = await telegramClient.getWebhookInfo()

        printWebhookInfo(info)

        break
      }

      default:
        console.error("Usage: npm run telegram:webhook:<set|delete|status>")

        process.exitCode = 1
    }
  } catch (error) {
    console.error(
      "Telegram webhook command failed:",
      error instanceof Error ? error.message : error,
    )

    process.exitCode = 1
  }
}

function printWebhookInfo(info: {
  url: string
  has_custom_certificate: boolean
  pending_update_count: number
  last_error_date?: number
  last_error_message?: string
}) {
  console.log("\nTelegram Webhook Status")
  console.log("-----------------------")
  console.log(`URL: ${info.url}`)
  console.log(`Custom certificate: ${info.has_custom_certificate}`)
  console.log(`Pending updates: ${info.pending_update_count}`)

  if (info.last_error_date) {
    console.log(
      `Last error date: ${new Date(info.last_error_date * 1000).toISOString()}`,
    )
  } else {
    console.log("Last error date: none")
  }

  console.log(`Last error message: ${info.last_error_message ?? "none"}`)
}

void main()
