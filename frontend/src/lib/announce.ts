import { formatInr } from "./formatInr"
import type { Draft, WebChatMessage } from "../types/chat"

/**
 * Says something to screen readers without moving focus: one polite live
 * region for the whole app. The conversation itself isn't a live region (it
 * would read out every card), so replies and saves are announced through here.
 */
let region: HTMLElement | null = null

export function announce(text: string): void {
  if (typeof document === "undefined" || !text.trim()) return
  if (!region || !region.isConnected) {
    region = document.createElement("div")
    region.className = "sr-only"
    region.setAttribute("role", "status")
    region.setAttribute("aria-live", "polite")
    region.setAttribute("aria-atomic", "true")
    region.dataset.announcer = ""
    document.body.append(region)
  }
  const target = region
  // Empty it first, so the same words twice in a row are still read.
  target.textContent = ""
  setTimeout(() => {
    target.textContent = text
  }, 50)
}

/** "Saved ₹450 at Swiggy", "Check and save: ₹450 at Swiggy", or null when it isn't a transaction. */
export function spokenDraft(draft: Draft): string | null {
  const fields = draft.transaction
  if (draft.kind !== "CREATE_TRANSACTION" || !fields) return null
  const amount = Number(fields.amount) > 0 ? formatInr(fields.amount) : "an amount"
  const where = fields.merchant ? ` ${fields.type === "INCOME" ? "from" : fields.type === "TRANSFER" ? "to" : "at"} ${fields.merchant}` : ""
  switch (draft.status) {
    case "CONFIRMED":
      return `Saved ${amount}${where}`
    case "PROPOSED":
      return `Check and save: ${amount}${where}`
    case "UNDONE":
      return `Undone: ${amount}${where}`
    case "DISCARDED":
      return "Discarded"
    default:
      return null
  }
}

/** What a reply says, read aloud: its saves when there are any, otherwise its words. */
export function spokenReply(message: WebChatMessage): string {
  const drafts = message.parts?.flatMap((part) => (part.type === "drafts" ? part.drafts : [])) ?? []
  const lines = drafts.map(spokenDraft).filter((line): line is string => line !== null)
  if (lines.length > 0 && lines.length === drafts.length) return lines.join(". ")
  return message.content
}
