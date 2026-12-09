import { describe, expect, it } from "vitest"
import { spokenDraft, spokenReply } from "./announce"
import type { Draft } from "../types/chat"

const draft = (status: Draft["status"], type: "EXPENSE" | "INCOME" = "EXPENSE"): Draft => ({
  id: "d1",
  kind: "CREATE_TRANSACTION",
  status,
  transactionId: "t1",
  english: null,
  transaction: { type, amount: "450", merchant: "Swiggy", category: "Food", categoryId: null, date: "2026-12-07T00:00:00.000Z", note: null },
})

describe("what screen readers hear", () => {
  it("says what was saved, and where", () => {
    expect(spokenDraft(draft("CONFIRMED"))).toBe("Saved ₹450 at Swiggy")
    expect(spokenDraft(draft("CONFIRMED", "INCOME"))).toBe("Saved ₹450 from Swiggy")
    expect(spokenDraft(draft("PROPOSED"))).toBe("Check and save: ₹450 at Swiggy")
    expect(spokenDraft(draft("UNDONE"))).toBe("Undone: ₹450 at Swiggy")
  })

  it("reads a reply's saves, or its words when it has none", () => {
    const base = { id: "m", role: "ASSISTANT" as const, createdAt: "2026-12-07T00:00:00.000Z" }
    expect(spokenReply({ ...base, content: "Saved.", parts: [{ type: "drafts", drafts: [draft("CONFIRMED")] }] })).toBe("Saved ₹450 at Swiggy")
    expect(spokenReply({ ...base, content: "You have one goal.", parts: [] })).toBe("You have one goal.")
  })
})
