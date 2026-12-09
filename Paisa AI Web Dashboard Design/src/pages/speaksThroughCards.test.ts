import { describe, expect, it } from "vitest"
import type { Draft, WebChatMessage } from "../types/chat"
import { speaksThroughCards } from "./ChatPage"

const saved: Draft = { id: "d", kind: "CREATE_TRANSACTION", status: "CONFIRMED", transactionId: "tx-1", english: null }
const reply = (drafts: Draft[]): WebChatMessage => ({
  id: "a",
  role: "ASSISTANT",
  content: "Saved 2 from your messages. 1 was already saved.",
  parts: [{ type: "drafts", drafts }],
  createdAt: "2026-12-07T00:00:00.000Z",
})

describe("speaksThroughCards", () => {
  it("drops the line under a single settled card", () => {
    expect(speaksThroughCards(reply([saved]))).toBe(true)
  })

  it("keeps it while the card waits, and with several cards so skipped ones are mentioned", () => {
    expect(speaksThroughCards(reply([{ ...saved, status: "PROPOSED" }]))).toBe(false)
    expect(speaksThroughCards(reply([saved, { ...saved, id: "e" }]))).toBe(false)
  })
})
