# Paisa AI — API Reference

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
| `GET` | `/api/financial/summary` | Monthly income / expenses / transfers / net savings |
| `GET` | `/api/financial/categories` | Expense totals by category |
| `GET` | `/api/financial/merchants` | Expense totals by merchant |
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
