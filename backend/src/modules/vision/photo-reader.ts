import { reportGeminiUsage, type GeminiUsage } from "../ai/providers/gemini.provider.js"
import { z } from "zod"

/**
 * Reads a payment from a photo: a shop receipt, a bill, or a screenshot from
 * GPay, PhonePe, Paytm or a bank app. One model call per photo; what it reads
 * comes back as confirm cards, never saved straight away, because a misread
 * amount is worse than a tap.
 */

export type PhotoInput = { data: Buffer; mimeType: string }

export type PhotoPayment = {
  type: "EXPENSE" | "INCOME" | "TRANSFER"
  amount: string
  merchant: string | null
  /** YYYY-MM-DD when the photo shows it. */
  date: string | null
  /** UPI transaction ID / UTR, used to skip a payment already saved. */
  reference: string | null
  note: string | null
}

export type PhotoReading = { kind: "payments"; items: PhotoPayment[] } | { kind: "none" }

export interface PhotoReader {
  read(photo: PhotoInput, context: { today: string; caption: string | null }): Promise<PhotoReading>
}

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"] as const
export const MAX_PHOTO_BYTES = 6 * 1024 * 1024

const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models"

const SYSTEM = `You read Indian payment photos for a money-tracking app.
The photo may be a shop receipt or bill, a UPI app screen (Google Pay, PhonePe, Paytm, BHIM, a bank app), a bank SMS screenshot, or something else.

Return every COMPLETED payment you can see:
- type: EXPENSE when the user paid ("Paid to", "Sent to", "Debited", a receipt they paid), INCOME when they received money ("Received from", "Credited"), TRANSFER only for moving money between their own accounts.
- amount: digits with an optional decimal point, no commas or symbols. For a receipt use the final total actually paid (grand total, after tax and discounts), not a subtotal or a single line.
- merchant: the shop, company or person paid or paid by, as a short name (e.g. "Swiggy", "DMart", "Rahul Sharma"). Null if not shown.
- date: YYYY-MM-DD if the photo shows the date; otherwise null. Today is {today}; use it to place dates with no year.
- reference: the UPI transaction ID, UTR or bank reference number if shown; otherwise null.
- note: a few words only when useful (e.g. "electricity bill", "2 items"); otherwise null.

Skip failed, pending, declined or cancelled payments, payment requests, and offers. A list of several payments (a transaction history screen) gives several items.
If the photo isn't about a payment, or you can't read an amount with confidence, return isPayment false and no items. Never guess an amount.
The user may have added a note: {caption}`

const responseSchema = {
  type: "OBJECT",
  properties: {
    isPayment: { type: "BOOLEAN" },
    items: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          type: { type: "STRING", enum: ["EXPENSE", "INCOME", "TRANSFER"] },
          amount: { type: "STRING" },
          merchant: { type: "STRING", nullable: true },
          date: { type: "STRING", nullable: true },
          reference: { type: "STRING", nullable: true },
          note: { type: "STRING", nullable: true },
        },
        required: ["type", "amount"],
      },
    },
  },
  required: ["isPayment", "items"],
}

const itemSchema = z.object({
  type: z.enum(["EXPENSE", "INCOME", "TRANSFER"]),
  amount: z.string(),
  merchant: z.string().nullish(),
  date: z.string().nullish(),
  reference: z.string().nullish(),
  note: z.string().nullish(),
})

const readingSchema = z.object({ isPayment: z.boolean(), items: z.array(z.unknown()).default([]) })

/** Keeps only what can be trusted: a positive amount, a real date, a sane reference. */
export function toReading(raw: unknown): PhotoReading {
  const parsed = readingSchema.safeParse(raw)
  if (!parsed.success || !parsed.data.isPayment) return { kind: "none" }

  const items: PhotoPayment[] = []
  for (const entry of parsed.data.items) {
    const item = itemSchema.safeParse(entry)
    if (!item.success) continue
    const amount = item.data.amount.replace(/[,\s₹]|rs\.?|inr/gi, "")
    if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(amount) || !(Number(amount) > 0)) continue
    const date = item.data.date && /^\d{4}-\d{2}-\d{2}$/.test(item.data.date) && !Number.isNaN(Date.parse(item.data.date)) ? item.data.date : null
    // "UPI Ref: 6345 1234 5678" → "634512345678", the form a bank SMS uses.
    const reference = item.data.reference
      ?.replace(/^\s*(?:upi|utr|txn|transaction|ref(?:erence)?)(?:\s*(?:ref|id|no\.?|number))*\s*[:#-]?\s*/i, "")
      .replace(/\s+/g, "")
    items.push({
      type: item.data.type,
      amount,
      merchant: item.data.merchant?.trim().slice(0, 120) || null,
      date,
      reference: reference && /^[A-Za-z0-9]{8,40}$/.test(reference) ? reference : null,
      note: item.data.note?.trim().slice(0, 200) || null,
    })
  }
  return items.length > 0 ? { kind: "payments", items: items.slice(0, 20) } : { kind: "none" }
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>

export class GeminiPhotoReader implements PhotoReader {
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  async read(photo: PhotoInput, context: { today: string; caption: string | null }): Promise<PhotoReading> {
    const system = SYSTEM.replace("{today}", context.today).replace("{caption}", context.caption ? `"${context.caption.slice(0, 300)}"` : "(none)")
    const response = await this.fetchImpl(`${GEMINI_ENDPOINT}/${encodeURIComponent(this.model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": this.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [
          {
            role: "user",
            parts: [{ inline_data: { mime_type: photo.mimeType, data: photo.data.toString("base64") } }, { text: "Read the payment in this photo." }],
          },
        ],
        generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema },
      }),
      signal: AbortSignal.timeout(25_000),
    })

    if (!response.ok) throw new Error(`photo reading failed with status ${response.status}`)
    const data = (await response.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; usageMetadata?: GeminiUsage }
    reportGeminiUsage(this.model, data.usageMetadata)
    const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("").trim()
    if (!text) throw new Error("photo reading returned nothing")
    try {
      return toReading(JSON.parse(text))
    } catch {
      throw new Error("photo reading returned unreadable JSON")
    }
  }
}

/**
 * A fast model by default: a photo should read in a couple of seconds. (The
 * larger flash models took 30s+ to answer even a one-line request in testing.)
 */
export const DEFAULT_PHOTO_MODEL = "gemini-3.1-flash-lite"

/** Null when no vision model is set up: the chat then says photos aren't available. */
export function createPhotoReader(config: { GEMINI_API_KEY?: string; PHOTO_MODEL?: string }): PhotoReader | null {
  if (!config.GEMINI_API_KEY) return null
  return new GeminiPhotoReader(config.GEMINI_API_KEY, config.PHOTO_MODEL ?? DEFAULT_PHOTO_MODEL)
}
