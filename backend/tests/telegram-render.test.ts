import { describe, expect, it } from "vitest"

import type { DraftView } from "../src/modules/assistant/drafts.js"
import { candidateId, parseCardAction, renderDraft, renderReply } from "../src/modules/telegram/telegram-render.js"

const WEB = "https://milo.example"
const ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d"

function draft(fields: Partial<DraftView> & Record<string, unknown>): DraftView {
  return { id: ID, kind: "CREATE_TRANSACTION", status: "PROPOSED", transactionId: null, english: null, undoable: false, ...fields } as DraftView
}

const income = {
  transaction: { type: "INCOME", amount: "152000", merchant: "Salary", categoryId: "c1", category: "Salary", date: "2026-12-01", note: null },
}

describe("Telegram cards", () => {
  it("writes a proposed transaction out, with Save and Discard", () => {
    const card = renderDraft(draft(income), "ENGLISH", WEB)
    expect(card.text).toContain("+₹1,52,000 · Salary")
    expect(card.buttons).toEqual([[
      { text: "Save", callback_data: `d:s:${ID}` },
      { text: "Discard", callback_data: `d:x:${ID}` },
    ]])
  })

  it("speaks the user's language on its buttons", () => {
    const card = renderDraft(draft(income), "HINGLISH", WEB)
    expect(card.buttons?.[0]?.map((button) => button.text)).toEqual(["Save karo", "Rehne do"])
  })

  it("offers one button per match when Milo asks which one", () => {
    const view = draft({
      kind: "DELETE_TRANSACTION",
      candidates: [
        { id: "t1", type: "EXPENSE", amount: "450", merchant: "Swiggy", category: "Food", date: "2026-12-08" },
        { id: "t2", type: "EXPENSE", amount: "300", merchant: "Swiggy", category: "Food", date: "2026-12-05" },
      ],
    })
    const card = renderDraft(view, "ENGLISH", WEB)
    expect(card.text).toContain("Which one?")
    expect(card.buttons?.slice(0, 2).map((row) => row[0])).toEqual([
      { text: "−₹450 · Swiggy · Food · 8 Dec", callback_data: `d:p:${ID}:0` },
      { text: "−₹300 · Swiggy · Food · 5 Dec", callback_data: `d:p:${ID}:1` },
    ])
    expect(candidateId(view, 1)).toBe("t2")
    expect(candidateId(view, 5)).toBeNull()
  })

  it("sends what only the app can fill in to the app", () => {
    const card = renderDraft(draft({ kind: "ADD_SAVING", candidates: [{ id: "g1", name: "Bike" }], saving: { amount: null, note: null } }), "ENGLISH", WEB)
    expect(card.text).toContain("Fill it in on Milo")
    expect(card.buttons).toEqual([[{ text: "Open Milo", url: "https://milo.example/chat" }]])
  })

  it("asks Paid or Not paid on a due repeating payment", () => {
    const card = renderDraft(
      draft({ kind: "RECURRING_DUE", recurring: { id: "r1", merchant: "Rent", amount: "18000", type: "EXPENSE" }, due: "2026-12-01" }),
      "ENGLISH",
      WEB,
    )
    expect(card.text).toContain("Rent (₹18,000) was due 1 Dec. Did you pay it?")
    expect(card.buttons?.[0]?.map((button) => button.text)).toEqual(["Paid", "Not paid"])
  })

  it("shows a saved card with Undo, and a discarded one without buttons", () => {
    const saved = renderDraft(draft({ ...income, status: "CONFIRMED", undoable: true }), "ENGLISH", WEB)
    expect(saved.text).toContain("✓ Saved")
    expect(saved.buttons).toEqual([[{ text: "Undo", callback_data: `d:u:${ID}` }]])

    const discarded = renderDraft(draft({ ...income, status: "DISCARDED" }), "ENGLISH", WEB)
    expect(discarded.text).toContain("– Discarded")
    expect(discarded.buttons).toBeUndefined()
  })
})

describe("Telegram button data", () => {
  it("reads back every action a card can carry", () => {
    expect(parseCardAction(`d:s:${ID}`)).toEqual({ action: "save", draftId: ID })
    expect(parseCardAction(`d:x:${ID}`)).toEqual({ action: "discard", draftId: ID })
    expect(parseCardAction(`d:u:${ID}`)).toEqual({ action: "undo", draftId: ID })
    expect(parseCardAction(`d:p:${ID}:3`)).toEqual({ action: "pick", draftId: ID, index: 3 })
  })

  it("ignores anything it didn't make", () => {
    for (const data of [undefined, "", "hello", `d:s:${ID}:1`, `d:p:${ID}`, "d:s:not-an-id", `d:z:${ID}`]) {
      expect(parseCardAction(data)).toBeNull()
    }
  })

  it("stays inside Telegram's 64-byte limit", () => {
    expect(new TextEncoder().encode(`d:p:${ID}:12`).length).toBeLessThanOrEqual(64)
  })
})

describe("Telegram replies", () => {
  it("writes lists out under the reply line", () => {
    const text = renderReply(
      "Here are your budgets.",
      [
        { type: "budgets", items: [{ id: "b1", category: "Food", amount: "10000", spent: "6840", percentage: 68.4 }] },
        { type: "drafts", draftIds: ["x"] },
      ],
      WEB,
    )
    expect(text).toBe("Here are your budgets.\n\nFood: ₹6,840 of ₹10,000 (68%)")
  })

  it("points to the app for the rest of a long list", () => {
    const items = Array.from({ length: 20 }, (_, index) => ({
      id: `t${index}`,
      type: "EXPENSE" as const,
      amount: "100",
      merchant: "Chai",
      category: "Food",
      date: "2026-12-08",
    }))
    const text = renderReply("Your transactions.", [{ type: "transactions", items, total: 20, hasMore: false }], WEB)
    expect(text).toContain("…and 5 more in Milo: https://milo.example/chat")
  })
})
