process.env.DOTENV_CONFIG_QUIET = "true"
process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@localhost:5432/paisa_ai_test"
process.env.TELEGRAM_BOT_TOKEN ??= "test-bot-token"
process.env.TELEGRAM_WEBHOOK_SECRET ??= "test-webhook-secret"
process.env.TELEGRAM_WEBHOOK_URL ??= "https://example.com/api/webhooks/telegram"
process.env.NODE_ENV = "test"
process.env.PORT ??= "4000"
process.env.GOOGLE_CLIENT_ID ??= "test-google-client"
process.env.GOOGLE_CLIENT_SECRET ??= "test-google-secret"
process.env.GOOGLE_REDIRECT_URI ??= "http://localhost:4000/api/auth/google/callback"
process.env.GOOGLE_AUTH_SUCCESS_REDIRECT ??= "http://localhost:3000"
// Fixed, not ??=: a developer's backend/.env must not change what tests expect.
process.env.MILO_WEB_URL = "http://localhost:3000"
