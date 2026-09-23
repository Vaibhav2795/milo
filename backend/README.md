# Paisa AI

Expense tracking backend with a REST API and Telegram bot. Slash commands stay deterministic. Free-form messages use an optional AI provider.

```
Paisa AI
├── REST API          Fastify (transactions + financial summaries)
├── Telegram webhook  secret-validated, idempotent updates
├── PostgreSQL        source of truth
├── Prisma            schema + migrations + client
├── deterministic parser   /start /expense /income /transfer /summary /transactions
├── optional AI providers  Gemini, OpenAI, DeepSeek (free-form text only)
└── financial APIs    monthly summary, categories, merchants
```

## Prerequisites

- Node.js 20+
- PostgreSQL
- A Telegram bot token from [@BotFather](https://t.me/BotFather)
- A public HTTPS URL for the webhook (e.g. Cloudflare Tunnel / ngrok) in development

## Setup

```bash
cd backend
cp .env.example .env
# edit .env with your DATABASE_URL and Telegram values

npm install
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run dev
```

Server listens on `http://localhost:4000` by default.

## API documentation

Full endpoint reference (request/response shapes, query params, curl examples):

→ **[docs/API.md](./docs/API.md)**

## Environment

See `.env.example`:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `TELEGRAM_BOT_TOKEN` | Bot API token |
| `TELEGRAM_WEBHOOK_SECRET` | Shared secret for `X-Telegram-Bot-Api-Secret-Token` |
| `TELEGRAM_WEBHOOK_URL` | Public HTTPS webhook URL |
| `PORT` | HTTP port (default `4000`) |
| `NODE_ENV` | `development` \| `test` \| `production` |
| `AI_PROVIDER` | Optional: `gemini`, `openai`, or `deepseek` |
| `GEMINI_API_KEY` | Required only when `AI_PROVIDER=gemini` |
| `GEMINI_MODEL` | Default `gemini-3.1-flash-lite` |
| `OPENAI_API_KEY` | Required only when `AI_PROVIDER=openai` |
| `OPENAI_MODEL` | Default `gpt-4o-mini` |
| `DEEPSEEK_API_KEY` | Required only when `AI_PROVIDER=deepseek` |
| `DEEPSEEK_MODEL` | Default `deepseek-chat` |

## Telegram webhook

1. Expose local `4000` over HTTPS (tunnel).
2. Set `TELEGRAM_WEBHOOK_URL` to `https://<host>/api/webhooks/telegram`.
3. Register the webhook:

```bash
npm run telegram:webhook:set
npm run telegram:webhook:status
```

Other commands:

```bash
npm run telegram:webhook:delete
```

Telegram sends `X-Telegram-Bot-Api-Secret-Token`; mismatches return `401`.

### Bot commands

Slash commands are parsed deterministically and are never sent to a model:

```
/start
/expense 450 Swiggy
/income 210000 Salary
/transfer 10000 Mom
/summary
/transactions
```

A malformed command such as `/expense 450` stays on that parser and returns a command hint.

Free-form text, such as "spent 450 on Swiggy", is sent to the configured provider. Gemini, OpenAI, and DeepSeek are supported. Leave `AI_PROVIDER` unset and those messages get "AI understanding isn't enabled yet." The app still starts, and slash commands keep working.

Model output is validated with the Zod `FinancialIntent` schema. Invalid JSON, amounts, or shapes become `UNKNOWN`. Tests mock the provider HTTP calls and do not contact Gemini, OpenAI, or DeepSeek.

### Idempotency

1. `TelegramUpdate.updateId` is unique — duplicate updates are ignored.
2. `ChatMessage` has `@@unique([source, externalMessageId])` — if the same Telegram message is persisted again, processing is skipped (no duplicate transactions or replies).

## REST API

POC auth: pass `userId` (UUID) as a query parameter.

### Transactions

```bash
# Create
curl -X POST "http://localhost:4000/api/transactions?userId=USER_UUID" \
  -H "Content-Type: application/json" \
  -d '{"type":"EXPENSE","amount":450,"source":"MANUAL","merchant":"Swiggy"}'

# List
curl "http://localhost:4000/api/transactions?userId=USER_UUID&page=1&limit=20"

# Get / update / delete
curl "http://localhost:4000/api/transactions/TX_UUID?userId=USER_UUID"
curl -X PATCH "http://localhost:4000/api/transactions/TX_UUID?userId=USER_UUID" \
  -H "Content-Type: application/json" \
  -d '{"merchant":"Zomato"}'
curl -X DELETE "http://localhost:4000/api/transactions/TX_UUID?userId=USER_UUID"
```

Filters on list: `type`, `categoryId`, `from`, `to` (ISO datetimes).

### Financial

```bash
curl "http://localhost:4000/api/financial/summary?userId=USER_UUID&year=2026&month=9"
curl "http://localhost:4000/api/financial/categories?userId=USER_UUID&year=2026&month=9"
curl "http://localhost:4000/api/financial/merchants?userId=USER_UUID&year=2026&month=9"
```

Business rule: **net savings = income − expenses**. Transfers are tracked separately and do not reduce savings.

### Health

```bash
curl http://localhost:4000/health
```

## Tests

```bash
npm test
```

## Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start API with reload |
| `npm run build` / `npm start` | Production build + run |
| `npm run prisma:generate` | Generate Prisma client |
| `npm run prisma:migrate` | Run migrations |
| `npm run prisma:seed` | Seed categories |
| `npm test` | Vitest suite |
