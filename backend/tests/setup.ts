process.env.DOTENV_CONFIG_QUIET = "true"
process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@localhost:5432/paisa_ai_test"
process.env.TELEGRAM_BOT_TOKEN ??= "test-bot-token"
process.env.TELEGRAM_WEBHOOK_SECRET ??= "test-webhook-secret"
process.env.TELEGRAM_WEBHOOK_URL ??= "https://example.com/api/webhooks/telegram"
process.env.NODE_ENV = "test"
process.env.PORT ??= "4000"
