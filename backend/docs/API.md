# Milo — API Reference

Base URL (local): `http://localhost:4000`

POC auth: pass `userId` (UUID) as a **query parameter** on transaction and financial routes. There is no session/JWT yet.

Amounts are validated as positive numbers at the HTTP boundary and stored as `Decimal` in PostgreSQL. JSON responses serialize decimals as strings.

---

## Overview

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/transactions` | Create a transaction |
| `GET` | `/api/transactions` | List transactions (paginated + filters) |
| `GET` | `/api/transactions/:id` | Get one transaction |
| `PATCH` | `/api/transactions/:id` | Update a transaction |
| `DELETE` | `/api/transactions/:id` | Delete a transaction |
| `GET` | `/api/categories` | Built-in categories and the user's own (session required) |
| `POST` | `/api/categories` | Make a category of the user's own (session required) |
| `PATCH` | `/api/categories/:id` | Rename one of the user's own (session required) |
| `GET` | `/api/categories/:id/usage` | What deleting it would move (session required) |
| `DELETE` | `/api/categories/:id` | Delete one of the user's own; its spends move to Other (session required) |
| `GET` | `/api/usage` | The user's plan and today's allowance (session required) |
| `GET` | `/api/admin/ai-usage` | AI spend report (admins only) |
| `GET` | `/api/admin/users` | Find users by email, with their plan (admins only) |
| `PATCH` | `/api/admin/users/:id/plan` | Move a user between FREE and PRO (admins only) |
| `GET` | `/api/financial/summary` | Monthly income / expenses / transfers / net savings |
| `GET` | `/api/financial/categories` | Expense totals by category |
| `GET` | `/api/financial/merchants` | Expense totals by merchant |
| `GET` | `/api/chat/messages` | Web chat history (session required) |
| `POST` | `/api/chat/messages` | Send a web chat message to Milo (session required) |
| `POST` | `/api/chat/photo` | Send a receipt or payment screenshot to Milo (session required) |
| `POST` | `/api/chat/drafts/:id/confirm` | Confirm a card, with optional edits (session required) |
| `POST` | `/api/chat/drafts/:id/discard` | Discard a proposed card (session required) |
| `POST` | `/api/chat/drafts/:id/undo` | Take back a change Milo saved (session required) |
| `GET` | `/api/chat/drafts/:id` | One card as it is now (session required) |
| `POST` | `/api/chat/drafts/:id/category` | Move a saved transaction to another category (session required) |
| `POST` | `/api/chat/drafts/:id/remember-category` | Always use that category for the merchant (session required) |
| `POST` | `/api/chat/transactions/more` | The next page of a transactions list shown in chat (session required) |
| `DELETE` | `/api/chat/messages` | Clear the web chat; saved data stays (session required) |
| `GET` | `/api/voice` | Whether voice notes are on (session required) |
| `POST` | `/api/voice/transcribe` | Turn a voice note into text (session required) |
| `POST` | `/api/webhooks/telegram` | Telegram bot webhook |
| `GET` | `/health` | Liveness check |

### Common error shape

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid query parameters",
    "details": {}
  }
}
```

| Status | Code | When |
|---|---|---|
| `400` | `VALIDATION_ERROR` | Bad body, params, or query |
| `401` | `UNAUTHORIZED` | Telegram webhook secret mismatch |
| `404` | `NOT_FOUND` | Transaction missing for that user |
| `500` | `INTERNAL_ERROR` | Unexpected server/DB error (generic message) |

---

## Transactions

### `POST /api/transactions`

Create a transaction for a user.

**Query**

| Param | Type | Required | Notes |
|---|---|---|---|
| `userId` | UUID | yes | Owner of the transaction |

**Body**

| Field | Type | Required | Notes |
|---|---|---|---|
| `type` | `"EXPENSE"` \| `"INCOME"` \| `"TRANSFER"` | yes | |
| `amount` | number | yes | Must be `> 0` |
| `source` | `"TELEGRAM"` \| `"WEB"` \| `"MANUAL"` | yes | |
| `currency` | string (3) | no | Default `"INR"` |
| `merchant` | string \| null | no | Max 255 |
| `categoryId` | UUID \| null | no | |
| `description` | string \| null | no | Max 1000 |
| `transactionDate` | ISO datetime string | no | Defaults to now |
| `sourceMessageId` | string \| null | no | Max 255 |
| `rawInput` | string \| null | no | Max 5000 |

**Example**

```bash
curl -X POST "http://localhost:4000/api/transactions?userId=ac76ac05-412e-423f-8c9e-362df136c86e" \
  -H "Content-Type: application/json" \
  -d '{
    "type": "EXPENSE",
    "amount": 450,
    "source": "MANUAL",
    "merchant": "Swiggy"
  }'
```

**Response** `201`

```json
{
  "data": {
    "id": "49c543cb-4ab0-402f-9b2e-14068b5ec7db",
    "userId": "ac76ac05-412e-423f-8c9e-362df136c86e",
    "type": "EXPENSE",
    "amount": "450",
    "currency": "INR",
    "merchant": "Swiggy",
    "categoryId": null,
    "description": null,
    "transactionDate": "2026-09-23T11:00:00.000Z",
    "source": "MANUAL",
    "category": null
  }
}
```

---

### `GET /api/transactions`

List transactions for a user.

**Query**

| Param | Type | Required | Default | Notes |
|---|---|---|---|---|
| `userId` | UUID | yes | | |
| `page` | int `> 0` | no | `1` | |
| `limit` | int `1–100` | no | `20` | |
| `type` | `EXPENSE` \| `INCOME` \| `TRANSFER` | no | | |
| `categoryId` | UUID | no | | |
| `from` | ISO datetime | no | | Inclusive lower bound on `transactionDate` |
| `to` | ISO datetime | no | | Inclusive upper bound on `transactionDate` |

**Example**

```bash
curl "http://localhost:4000/api/transactions?userId=ac76ac05-412e-423f-8c9e-362df136c86e&page=1&limit=20&type=EXPENSE"
```

**Response** `200`

```json
{
  "data": [
    {
      "id": "49c543cb-4ab0-402f-9b2e-14068b5ec7db",
      "type": "EXPENSE",
      "amount": "450",
      "merchant": "Swiggy",
      "category": null
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1
  }
}
```

Sorted by `transactionDate` descending.

---

### `GET /api/transactions/:id`

Fetch a single transaction owned by `userId`.

**Params:** `id` — UUID  
**Query:** `userId` — UUID (required)

```bash
curl "http://localhost:4000/api/transactions/49c543cb-4ab0-402f-9b2e-14068b5ec7db?userId=ac76ac05-412e-423f-8c9e-362df136c86e"
```

**Response** `200` — `{ "data": { ...transaction } }`  
**Response** `404` — transaction not found for that user

---

### `PATCH /api/transactions/:id`

Partial update.

**Params:** `id` — UUID  
**Query:** `userId` — UUID (required)

**Body** (all optional)

| Field | Type |
|---|---|
| `type` | `EXPENSE` \| `INCOME` \| `TRANSFER` |
| `amount` | number `> 0` |
| `currency` | string (3) |
| `merchant` | string \| null |
| `categoryId` | UUID \| null |
| `description` | string \| null |
| `transactionDate` | ISO datetime |

```bash
curl -X PATCH "http://localhost:4000/api/transactions/49c543cb-4ab0-402f-9b2e-14068b5ec7db?userId=ac76ac05-412e-423f-8c9e-362df136c86e" \
  -H "Content-Type: application/json" \
  -d '{"merchant":"Zomato"}'
```

**Response** `200` — `{ "data": { ...updated } }`  
**Response** `404` — not found

---

### `DELETE /api/transactions/:id`

**Params:** `id` — UUID  
**Query:** `userId` — UUID (required)

```bash
curl -X DELETE "http://localhost:4000/api/transactions/49c543cb-4ab0-402f-9b2e-14068b5ec7db?userId=ac76ac05-412e-423f-8c9e-362df136c86e"
```

**Response** `204` — empty body  
**Response** `404` — not found

---

## Financial

All financial endpoints share:

| Param | Type | Required | Default |
|---|---|---|---|
| `userId` | UUID | yes | |
| `year` | int `2000–2100` | no | current UTC year |
| `month` | int `1–12` | no | current UTC month |

Period is the UTC calendar month `[year-month-01, next-month-01)`.

**Business rule:** `netSavings = income − expenses`. Transfers are tracked separately and **do not** reduce savings.

---

### `GET /api/financial/summary`

```bash
curl "http://localhost:4000/api/financial/summary?userId=ac76ac05-412e-423f-8c9e-362df136c86e&year=2026&month=9"
```

**Response** `200`

```json
{
  "data": {
    "year": 2026,
    "month": 9,
    "income": "100000",
    "expenses": "5000",
    "transfers": "20000",
    "netSavings": "95000"
  }
}
```

---

### Plans, allowance and AI spend

Every user is on `FREE` or `PRO`. The free plan gets `FREE_DAILY_AI_USES` AI uses (default 10) and
`FREE_DAILY_PHOTOS` photos (default 2) a day, counted in the user's own time zone. An AI use is a chat or
Telegram message that needs the AI to read it, or a voice note. Quick entries ("450 Swiggy"), slash commands
and bank SMS never count. A use is given back when the AI call fails.

At the limit, chat answers with route `limit` and says what still works; the voice endpoint answers `429`
`AI_LIMIT`. PRO has no limit (its uses are still counted).

`GET /api/usage`:

```json
{ "data": { "plan": "FREE", "day": "2026-12-08", "ai": { "used": 3, "limit": 10 }, "photo": { "used": 0, "limit": 2 }, "isAdmin": false } }
```

`limit` is `null` on PRO.

Every AI call is recorded (`ai_usage`): user, feature (`CHAT`, `PHOTO`, `VOICE`, `TELEGRAM`), provider, model,
tokens or seconds of audio, and the cost in dollars at the time. Prices come from
`src/modules/usage/ai-prices.ts`; override them with `AI_PRICES`. A model with no price is recorded with a
null cost and flagged in the report.

The admin routes answer `404` unless the signed-in email is in `ADMIN_EMAILS`.

`GET /api/admin/ai-usage?days=30` (1–180):
- `totals`: `calls`, `costUsd`, tokens, `users`, `unpricedCalls`.
- `byDay` (India time, every day of the period), `byFeature`, `byModel` (with `priced`).
- `topUsers`: the 20 costliest, with email and plan.
- `planning`: `costPerAiUse`, `costPerPhoto`, `freeUserMaxPerMonth` (a free user using the whole allowance
  every day for 30 days), `activeUserPerMonth`.
- `usdToInr`, for showing rupees.

`GET /api/admin/users?query=gmail` finds users by email. `PATCH /api/admin/users/:id/plan` with
`{ "plan": "PRO" }` changes a plan.

---

### Categories

Everyone shares the built-in categories (Food, Shopping, …). A user can add up to 30 of their own; nobody
else sees them. Milo picks an icon and colour from the name ("Food and Supplements" gets the health icon).

`GET /api/categories` lists both kinds:

```json
{ "data": [
  { "id": "uuid", "name": "Food", "slug": "food", "icon": "🍔", "glyph": null, "tone": null, "custom": false },
  { "id": "uuid", "name": "Food and Supplements", "slug": "food-and-supplements", "icon": null, "glyph": "heart", "tone": "teal", "custom": true }
] }
```

`POST /api/categories` with `{ "name": "food and supplements" }` tidies the name and answers `201` with the
category. A name the user already has, built-in or their own, gets `409` `CATEGORY_EXISTS`, with that category
in `data`. Spellings that differ only by a trailing "s" count as the same. An empty name, one over 30 characters,
or one with no letters gets `400` `VALIDATION_ERROR`; a 31st category gets `400` `CATEGORY_LIMIT`.

`PATCH /api/categories/:id` with `{ "name": "…" }` renames one of the user's own and picks its icon again.

`GET /api/categories/:id/usage` answers `{ "transactions": 3, "budgets": 1, "rules": 0 }`.

`DELETE /api/categories/:id`:
- moves its transactions and repeating payments to Other;
- deletes its budget and merchant rules;
- answers `{ "movedTo": { … }, "transactions": 3, "budgets": 1, "rules": 0 }`.

A built-in category, or another user's, is `404` for `PATCH` and `DELETE`. Transactions, budgets and repeating
payments accept only a category the user can see (`400 Category not found` otherwise).

In chat, `/category Food and Supplements` or "create a category called Food and Supplements" makes one with a
`CREATE_CATEGORY` card that can be undone; `/categories` lists the user's own.

---

### `GET /api/financial/categories`

Expense totals grouped by category for the month (uncategorized → `"Other"`).

```bash
curl "http://localhost:4000/api/financial/categories?userId=ac76ac05-412e-423f-8c9e-362df136c86e&year=2026&month=9"
```

**Response** `200`

```json
{
  "data": [
    { "category": "Food", "amount": "750" },
    { "category": "Other", "amount": "3000" }
  ]
}
```

---

### `GET /api/financial/merchants`

Expense totals grouped by merchant (highest amount first).

```bash
curl "http://localhost:4000/api/financial/merchants?userId=ac76ac05-412e-423f-8c9e-362df136c86e&year=2026&month=9"
```

**Response** `200`

```json
{
  "data": [
    { "merchant": "Swiggy", "amount": "850", "transactionCount": 2 },
    { "merchant": "Netflix", "amount": "500", "transactionCount": 1 }
  ]
}
```

---

## Telegram webhook

### `POST /api/webhooks/telegram`

Receives Telegram Bot API updates.

**Headers**

| Header | Required | Notes |
|---|---|---|
| `X-Telegram-Bot-Api-Secret-Token` | yes | Must match `TELEGRAM_WEBHOOK_SECRET` |

**Body:** Telegram `Update` JSON (`update_id`, optional `message`).

| Result | Status | Body |
|---|---|---|
| Invalid secret | `401` | `{ "error": { "code": "UNAUTHORIZED", ... } }` |
| Invalid payload | `200` | `{ "ok": true }` (ack so Telegram stops retrying) |
| Duplicate `update_id` | `200` | `{ "ok": true }` (ignored) |
| Processed / failed processing | `200` | `{ "ok": true }` (failures marked `FAILED` in DB) |

Idempotency:

1. `TelegramUpdate.updateId` is unique.
2. User `ChatMessage` uses `@@unique([source, externalMessageId])` — duplicate Telegram messages skip re-processing.

Register the webhook:

```bash
npm run telegram:webhook:set
npm run telegram:webhook:status
```

---

## Health

### `GET /health`

```bash
curl http://localhost:4000/health
```

**Response** `200`

```json
{ "status": "ok" }
```

---

## Web chat

All routes need the `milo_session` cookie; the user comes from the session, never from the request.
Transactions created from the web chat have `source: "WEB"`. Each user has one `WEB` conversation.

Each message is handled with at most one AI call, and Milo replies in the language it was written in
(English, Hindi or Hinglish):

1. Bank SMS, commands and simple one-liners are read without the AI: “450 Swiggy”, “swiggy pe 500”,
   “food budget 10000”, and one-word questions such as “goals” or “show my budgets”.
2. Anything else gets one AI call that returns the language, an English restatement and what to do,
   about transactions, budgets, goals, savings towards a goal, repeating payments or merchant rules.

Clear changes are saved straight away and shown with Undo:

- a new transaction with an amount and merchant, at most ₹50,000;
- setting a budget for a known category;
- a new goal with a name and target;
- savings towards the one matching goal, at most ₹50,000;
- a new repeating payment with a name and amount;
- pausing or resuming the one matching repeating payment;
- a merchant rule with a known category.

Anything the AI wasn't sure about, and every other edit or delete, comes back as a `PROPOSED` draft
that changes nothing until it is confirmed. (Telegram still uses its own pipeline.)

### `GET /api/chat/messages?limit=30&before=<message id>`

`limit` is 1–200 (default 50). Without `before`, returns the latest messages; with it, the messages just
older than that one. Either way they come oldest first, and `hasMore` says whether there are older ones.
Pages are ordered by time, then id, so paging back never repeats or skips a message:

```json
{
  "conversation": { "id": "uuid", "channel": "WEB" },
  "messages": [{ "id": "uuid", "role": "USER", "content": "Spent 450 on Swiggy", "parts": [], "language": null, "createdAt": "…" }],
  "hasMore": true
}
```

`language` is set on Milo's replies (`ENGLISH`, `HINDI` or `HINGLISH`), so the app labels its cards in
the same language; it is null on the user's messages. `parts` are the cards in a reply. Draft cards show each draft's current status, so a card confirmed or
undone later shows that in history.

| `type` | Fields |
|---|---|
| `drafts` | `drafts`: list of draft views (below) |
| `summary` | `year`, `month`, `income`, `expenses`, `transfers`, `netSavings` (strings, rupees); `categories`: up to five `{ name, amount }`, biggest spend first |
| `transactions` | `items` (`id`, `type`, `amount`, `merchant`, `category`, `date`), `total`, `hasMore`, `query` (the list's filters, for `POST /api/chat/transactions/more`) |
| `budgets` | `items` (`id`, `category`, `amount`, `spent`, `percentage`) |
| `goals` | `items` (`id`, `name`, `targetAmount`, `saved`, `percentage`, `targetDate`, `status`) |
| `recurring` | `items` (`id`, `type`, `amount`, `merchant`, `category`, `frequency`, `nextRunDate`, `isActive`) |
| `rules` | `items` (`id`, `merchant`, `category`); `id` is the merchant's match key, not a uuid |
| `insights` | `items` (`type`, `title`, `description`) |
| `image` | `thumb`: a small JPEG `data:` URL of a photo the user sent (on user messages only) |

List parts are left out when there is nothing to show; the reply text then says how to start.

A draft view:

```json
{
  "id": "uuid",
  "kind": "CREATE_TRANSACTION | UPDATE_TRANSACTION | DELETE_TRANSACTION",
  "status": "PROPOSED | CONFIRMED | DISCARDED | UNDONE",
  "undoable": true,
  "transactionId": "uuid or null",
  "english": "Last night I ordered pizza from Dominos for 650",
  "transaction": { "type": "EXPENSE", "amount": "650", "merchant": "Dominos", "categoryId": "uuid", "category": "Food", "date": "…", "note": null },
  "candidates": [{ "id": "uuid", "type": "EXPENSE", "amount": "450", "merchant": "Swiggy", "category": "Food", "date": "…" }],
  "changes": { "amount": "350" }
}
```

`transaction` is on create drafts; `candidates` (the matching transactions, up to five) on edits and
deletes; `changes` on edits. `english` is null when the message was read without the AI. `undoable`
says whether a confirmed draft of this kind can be undone.

Other kinds carry their own fields; every list of `candidates` uses the item shapes from the list parts above.

| `kind` | Fields |
|---|---|
| `SET_BUDGET` | `budget` (`categoryId`, `category`, `amount`); once saved, `result` (a budget) and `previous` (the old limit, or null) |
| `DELETE_BUDGET` | `candidates` (budgets) |
| `CREATE_GOAL` | `goal` (`name`, `targetAmount`, `targetDate`); once saved, `result` (a goal) |
| `UPDATE_GOAL` | `candidates` (goals), `changes` (`name`, `targetAmount`, `targetDate`, `status`) |
| `DELETE_GOAL` | `candidates` (goals) |
| `ADD_SAVING` | `candidates` (goals; after saving, the goal with its new total), `saving` (`amount`, `note`) |
| `CREATE_RECURRING` | `recurring` (`type`, `amount`, `merchant`, `categoryId`, `category`, `frequency`, `startDate`) |
| `UPDATE_RECURRING` | `candidates` (repeating payments), `changes` (`amount`, `isActive`, `nextRunDate`) |
| `DELETE_RECURRING` | `candidates` (repeating payments) |
| `SET_RULE` | `rule` (`merchant`, `categoryId`, `category`), `previous` |
| `DELETE_RULE` | `candidates` (rules) |
| `CREATE_CATEGORY` | `category` (`name`; once made, `id`, `glyph`, `tone`) |

`conversation` is `null` before the first message.

### `POST /api/chat/messages`

Body: `{ "content": "Spent 450 on Swiggy" }`: trimmed, 1–2000 characters. Rate limit: 30 per minute.

```json
{
  "conversation": { "id": "uuid", "channel": "WEB" },
  "userMessage": { "id": "uuid", "role": "USER", "content": "…", "createdAt": "…" },
  "assistantMessage": { "id": "uuid", "role": "ASSISTANT", "content": "…", "createdAt": "…" }
}
```

`500 CHAT_FAILED` when Milo can't produce a reply; the user's message is still saved.

Messages Milo answers without the AI:

- **Bank and UPI SMS**, pasted as they are. One SMS is saved straight away. Several, separated by
  blank lines or one per line, are saved together, skipping any whose bank reference is already saved
  (from an SMS or a photo). The reply counts what was saved and what was skipped.
- **Slash commands**: `/expenses`, `/income`, `/transactions` (each takes `today`, `yesterday`, `week`, `last 7 days`, `month`,
  `last month` or a word to filter by, e.g. `/expenses swiggy`), `/month`, `/budgets`, `/goals`,
  `/subscriptions`, `/rules`, `/insights` and `/help`. An unknown command gets a hint to type `/`.
  `/start`, `/expense`, `/transfer`, `/goal` and `/link` work as before.

### `POST /api/chat/photo`

A receipt, bill, UPI payment screen or bank-SMS screenshot. Milo reads it with Gemini (one call per
photo) and answers with confirm cards: nothing from a photo is saved until the user taps Save.
Payments already saved (same UPI/bank reference) and failed or pending ones are left out.

```json
{
  "image": "<base64, no data: prefix>",
  "mimeType": "image/jpeg | image/png | image/webp | image/heic | image/heif",
  "thumb": "data:image/jpeg;base64,…",
  "caption": "lunch with team",
  "clientMessageId": "uuid"
}
```

`thumb` (up to 60 KB) is kept on the user's message as an `image` part. `caption` is optional, up to
500 characters. The web app shrinks photos to 1600 px before sending. Response: the same shape as
`POST /api/chat/messages`. Rate limit: 10 per minute; body up to 10 MB.

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Missing or malformed fields |
| 413 | `TOO_LARGE` | The decoded image is over 6 MB |
| 415 | `UNSUPPORTED_IMAGE` | The bytes aren't a JPEG, PNG, WebP or HEIC image |
| 500 | `CHAT_FAILED` | The photo couldn't be read; sending it again with the same `clientMessageId` retries it |

Without `GEMINI_API_KEY`, Milo replies that photos aren't set up yet. `PHOTO_MODEL` picks the model
(default `gemini-3.1-flash-lite`).

### `DELETE /api/chat/messages`

Clears the web chat: deletes its messages and returns `{ "cleared": 42 }`. Transactions, budgets,
goals, rules and Telegram messages stay. Rate limit: 5 per minute.

### Saved transaction cards

A confirmed `CREATE_TRANSACTION` card shows its transaction as it is now (in history and from
`GET /api/chat/drafts/:id`), so a change made later, from the card or the details sheet, shows in the chat.

`POST /api/chat/drafts/:id/category` with `{ "categoryId": "uuid" }` moves the card's transaction to that
category and answers `{ "draft": … }` with the updated card. To undo, send the previous `categoryId`.

`POST /api/chat/drafts/:id/remember-category` saves a merchant rule from the transaction's name and current
category, so new payments to that merchant get it too. It answers with the rule's own `SET_RULE` card;
`POST /api/chat/drafts/<rule card id>/undo` takes the rule back. Both need a saved, not undone, transaction
card (`409 DRAFT_CONFLICT` otherwise; `400 VALIDATION_ERROR` for another kind of card, an unknown category,
or a transaction with no name).

### `POST /api/chat/drafts/:id/confirm`

Applies a `PROPOSED` draft. Optional body:

```json
{
  "changes": { "type": "EXPENSE", "amount": "600", "merchant": "Zomato", "categoryId": "uuid", "date": "2026-12-06T12:00:00Z", "note": "Team lunch", "name": "Bike", "targetDate": "2027-06-01" },
  "choiceId": "uuid"
}
```

Every field is optional. A new `merchant` without a `categoryId` gets that merchant's category.
`amount` is also a budget's limit, a goal's target or a saving; `name` and `targetDate` are for goals;
`date` is a repeating payment's next date. `choiceId` picks which candidate an edit, delete or saving
applies to (a rule's `id` is its match key); it's required when there are several. `transactionId` is
still accepted for the same purpose.
Returns `{ "draft": <draft view> }`. Confirming again returns the same result without repeating the change.

Errors: `400 VALIDATION_ERROR` (bad edits, or no amount), `400 CHOOSE_ONE` (several candidates, no
`choiceId`; the draft stays `PROPOSED`), `404 NOT_FOUND`, `409 DRAFT_CONFLICT` (already discarded or undone).

### `POST /api/chat/drafts/:id/discard`

Marks a `PROPOSED` draft `DISCARDED`. Returns `{ "draft": … }`; `409` if it was already confirmed.

### `POST /api/chat/drafts/:id/undo`

For a confirmed draft whose `undoable` is true: takes the change back (deletes the new transaction, goal,
saving or repeating payment, or puts back the old budget, rule or paused state) and marks the draft
`UNDONE`. Safe to repeat. `409` for other kinds and for drafts that were never confirmed.

## Voice notes

Voice is on when `STT_PROVIDER` (`sarvam`, `groq` or `openai`) and that provider's key are set. The
transcript goes back to the message box for the user to check; nothing is saved until it is sent as a
normal chat message, so a voice note still costs at most one AI call to understand.

### `GET /api/voice`

`{ "enabled": true, "maxSeconds": 30 }`. When `enabled` is false the app hides the microphone.

### `POST /api/voice/transcribe`

The body is the recording itself, with its type as `Content-Type`: `audio/webm`, `audio/ogg`,
`audio/mp4`, `audio/x-m4a`, `audio/aac`, `audio/mpeg` or `audio/wav` (codec parameters are fine).
At most 2 MB and 30 seconds. Rate limit: 12 per minute.

```json
{ "text": "swiggy pe 450", "language": "en-IN" }
```

`text` is empty when nothing was heard. `language` is the provider's guess, or null.

Errors: `413 TOO_LONG` (over 30 seconds or 2 MB), `415 UNSUPPORTED_AUDIO`, `502 TRANSCRIBE_FAILED`
(the provider failed), `503 VOICE_OFF`.

### More of a transactions list

`POST /api/chat/transactions/more` with `{ "query": <the list part's query>, "offset": <rows already shown> }`
answers `{ items, total, hasMore }`, up to 20 rows at a time. `query` holds `merchant`, `categoryId`, `type`,
`dateFrom`/`dateTo` (ISO times, fixed when the list was made), `minAmount`, `maxAmount` and `sortBy`; unknown
fields are refused (400). Results are always the signed-in user's own.
