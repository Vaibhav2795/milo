import { describe, expect, it } from "vitest"
import type { Draft, WebChatMessage } from "../../types/chat"
import { nextSteps } from "./NextSteps"

function assistant(parts: WebChatMessage["parts"]): WebChatMessage {
  return { id: "a", role: "ASSISTANT", content: "", parts, createdAt: "2026-12-07T00:00:00.000Z" }
}

const saved: Draft = { id: "d", kind: "CREATE_TRANSACTION", status: "CONFIRMED", transactionId: "tx-1", english: null }
const labels = (message: WebChatMessage) => nextSteps(message).map((step) => step.label)

describe("next steps", () => {
  it("offers nothing after the user's own message or plain text", () => {
    expect(nextSteps({ ...assistant([]), role: "USER" })).toEqual([])
    expect(nextSteps(assistant([]))).toEqual([])
  })

  it("offers nothing while a card waits for an answer", () => {
    expect(nextSteps(assistant([{ type: "drafts", drafts: [{ ...saved, status: "PROPOSED" }] }]))).toEqual([])
  })

  it("after a quick save: edit it, or see the month", () => {
    expect(nextSteps(assistant([{ type: "drafts", drafts: [saved] }]))).toEqual([
      { label: "Edit details", openTransaction: "tx-1" },
      { label: "How's my month?", prompt: "How's my month going?", send: true },
    ])
  })

  it("after an undo, nothing", () => {
    expect(labels(assistant([{ type: "drafts", drafts: [{ ...saved, status: "UNDONE" }] }]))).toEqual([])
  })

  it("follows the reply's topic, at most three", () => {
    expect(labels(assistant([{ type: "summary", year: 2026, month: 12, income: "0", expenses: "0", transfers: "0", netSavings: "0" }]))).toEqual([
      "Show budgets",
      "Recent spending",
      "Any insights?",
    ])
    expect(labels(assistant([{ type: "goals", items: [] }]))).toEqual(["Create a goal"])
    expect(labels(assistant([{ type: "budgets", items: [{ id: "b", category: "Travel", amount: "100", spent: "85", percentage: 85 }] }]))).toEqual([
      "Raise Travel budget",
      "How's my month?",
    ])
  })
})
