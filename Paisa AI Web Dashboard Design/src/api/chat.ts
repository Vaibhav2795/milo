import { apiGet, apiSend } from "../lib/apiClient"
import type { ConfirmInput, Draft, TransactionsPage, TransactionsQuery, WebChatHistory, WebChatReply } from "../types/chat"

/** Sending the same `clientMessageId` again returns the first reply instead of re-running it. */
export function sendWebChatMessage(content: string, clientMessageId?: string): Promise<WebChatReply> {
  const body = clientMessageId ? { content, clientMessageId } : { content }
  return apiSend<WebChatReply>("/api/chat/messages", "POST", body) as Promise<WebChatReply>
}

/** A receipt or UPI screenshot, already shrunk (see lib/photo), with an optional note. */
export function sendWebChatPhoto(
  photo: { image: string; mimeType: string; thumb: string },
  caption: string,
  clientMessageId?: string,
): Promise<WebChatReply> {
  const body = { ...photo, caption, ...(clientMessageId && { clientMessageId }) }
  return apiSend<WebChatReply>("/api/chat/photo", "POST", body) as Promise<WebChatReply>
}

export const HISTORY_PAGE = 30

/** The latest page, or with `before` (a message id) the page just older than it. */
export function getWebChatHistory(signal?: AbortSignal, before?: string): Promise<WebChatHistory> {
  const cursor = before ? `&before=${encodeURIComponent(before)}` : ""
  return apiGet<WebChatHistory>(`/api/chat/messages?limit=${HISTORY_PAGE}${cursor}`, signal)
}

/** Deletes the chat's messages. Transactions, budgets and goals stay. */
export async function clearWebChat(): Promise<number> {
  const result = await apiSend<{ cleared: number }>("/api/chat/messages", "DELETE")
  return result?.cleared ?? 0
}

type DraftResponse = { draft: Draft }

async function draftAction(
  id: string,
  action: "confirm" | "discard" | "undo" | "category" | "remember-category",
  body?: unknown,
): Promise<Draft> {
  const response = await apiSend<DraftResponse>(`/api/chat/drafts/${id}/${action}`, "POST", body ?? {})
  return (response as DraftResponse).draft
}

/** Confirming twice is safe: the server applies the change once. */
export function confirmDraft(id: string, input: ConfirmInput = {}): Promise<Draft> {
  return draftAction(id, "confirm", input)
}

export function discardDraft(id: string): Promise<Draft> {
  return draftAction(id, "discard")
}

export function undoDraft(id: string): Promise<Draft> {
  return draftAction(id, "undo")
}

/** Moves a saved transaction to another category, from its card. */
export function changeDraftCategory(id: string, categoryId: string): Promise<Draft> {
  return draftAction(id, "category", { categoryId })
}

/** Saves a rule: this merchant always goes in the transaction's category. Answers with the rule's card (it has Undo). */
export function rememberDraftCategory(id: string): Promise<Draft> {
  return draftAction(id, "remember-category")
}

/** A card as it is now, after its transaction was edited elsewhere. */
export async function getDraft(id: string): Promise<Draft> {
  return (await apiGet<DraftResponse>(`/api/chat/drafts/${id}`)).draft
}

/** The next rows of a transactions list in the chat: same filters, after the ones shown. */
export function moreTransactions(query: TransactionsQuery, offset: number): Promise<TransactionsPage> {
  return apiSend<TransactionsPage>("/api/chat/transactions/more", "POST", { query, offset }) as Promise<TransactionsPage>
}
