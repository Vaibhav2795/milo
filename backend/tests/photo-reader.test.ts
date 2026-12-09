import { describe, expect, it, vi } from "vitest"
import { GeminiPhotoReader, toReading } from "../src/modules/vision/photo-reader.js"
import { parseBankSms } from "../src/modules/transaction-input/bank-sms.registry.js"

describe("photo reader", () => {
  it("keeps only payments it can trust", () => {
    expect(
      toReading({
        isPayment: true,
        items: [
          { type: "EXPENSE", amount: "₹1,299.50", merchant: " DMart ", date: "2026-12-06", reference: "UPI 6345 1234 5678", note: "" },
          { type: "EXPENSE", amount: "0", merchant: "Nothing" },
          { type: "EXPENSE", amount: "about 300" },
          { type: "REFUND", amount: "100" },
        ],
      }),
    ).toEqual({
      kind: "payments",
      items: [{ type: "EXPENSE", amount: "1299.50", merchant: "DMart", date: "2026-12-06", reference: "634512345678", note: null }],
    })
    expect(toReading({ isPayment: false, items: [] })).toEqual({ kind: "none" })
    expect(toReading({ isPayment: true, items: [{ type: "EXPENSE", amount: "abc" }] })).toEqual({ kind: "none" })
    expect(toReading("nonsense")).toEqual({ kind: "none" })
  })

  it("sends the photo inline to Gemini and reads its JSON", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ isPayment: true, items: [{ type: "EXPENSE", amount: "450", merchant: "Swiggy" }] }) }] } }],
      }),
    )
    const reader = new GeminiPhotoReader("key", "gemini-test", fetchImpl)
    const reading = await reader.read({ data: Buffer.from("img"), mimeType: "image/png" }, { today: "2026-12-07", caption: "dinner" })

    expect(reading).toEqual({ kind: "payments", items: [{ type: "EXPENSE", amount: "450", merchant: "Swiggy", date: null, reference: null, note: null }] })
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain("/gemini-test:generateContent")
    const body = JSON.parse(String(init.body))
    expect(body.contents[0].parts[0]).toEqual({ inline_data: { mime_type: "image/png", data: Buffer.from("img").toString("base64") } })
    expect(body.systemInstruction.parts[0].text).toContain("Today is 2026-12-07")
    expect(body.systemInstruction.parts[0].text).toContain('"dinner"')
  })

  it("fails loudly on a bad response, so the chat can say so", async () => {
    const reader = new GeminiPhotoReader("key", "m", vi.fn(async () => new Response("no", { status: 500 })))
    await expect(reader.read({ data: Buffer.from("x"), mimeType: "image/jpeg" }, { today: "2026-12-07", caption: null })).rejects.toThrow(/500/)
  })

  it("stores photo payments so a later SMS for the same payment is seen as a repeat", () => {
    // The raw input the assistant keeps for a photo must read back with the same reference.
    expect(parseBankSms("Photo: paid ₹450 to Swiggy. UPI Ref: 634512345678")).toMatchObject({ reference: "634512345678", amount: "450" })
  })
})
