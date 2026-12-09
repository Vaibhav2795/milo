import { useCallback, useEffect, useRef, useState } from "react"
import { getWebChatHistory, sendWebChatMessage, sendWebChatPhoto } from "../api/chat"
import type { PreparedPhoto } from "../lib/photo"
import { ApiError } from "../lib/apiClient"
import { announce, spokenReply } from "../lib/announce"
import { haptic, noteSave } from "../lib/feedback"
import { refreshFinancialData } from "../lib/refreshData"
import type { Draft, TransactionsPage, TransactionSummary, WebChatMessage } from "../types/chat"

export type ChatMessageView = WebChatMessage & {
  failed?: boolean
  /** A photo that failed to send, kept so Retry can send it again. */
  photo?: PreparedPhoto
  /** Sent with the message so a retry can't be processed twice. */
  clientId?: string
  /** Typed while offline: sends by itself when the connection is back. */
  waiting?: boolean
  /** A reply that arrived in this visit, not loaded from history. */
  fresh?: boolean
}

/** Text typed while offline, kept across reloads until it has been sent. */
const OUTBOX_KEY = "milo-outbox"
type Queued = { clientId?: string; content: string; createdAt: string }

function readOutbox(): Queued[] {
  try {
    const stored = JSON.parse(localStorage.getItem(OUTBOX_KEY) ?? "[]") as unknown
    return Array.isArray(stored) ? (stored as Queued[]).filter((item) => typeof item?.content === "string") : []
  } catch {
    return []
  }
}

function writeOutbox(messages: ChatMessageView[]): void {
  try {
    // Photos stay in memory only: they're too big to keep, and Retry covers a reload.
    const queued: Queued[] = messages
      .filter((message) => message.waiting && !message.photo)
      .map(({ clientId, content, createdAt }) => ({ clientId, content, createdAt }))
    if (queued.length > 0) localStorage.setItem(OUTBOX_KEY, JSON.stringify(queued))
    else localStorage.removeItem(OUTBOX_KEY)
  } catch {
    // Private mode or full storage: the queue just won't survive a reload.
  }
}

function offline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false
}

function newClientId(): string | undefined {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : undefined
}

type WebChatState = {
  messages: ChatMessageView[]
  /** True until the saved conversation has loaded (or failed to). */
  loadingHistory: boolean
  sending: boolean
  error: string | null
  send: (content: string) => Promise<void>
  /** A receipt or payment screenshot, with an optional note. */
  sendPhoto: (photo: PreparedPhoto, caption: string) => Promise<void>
  retry: (messageId: string) => Promise<void>
  /** Puts a card's new state (saved, undone, …) into the conversation. */
  replaceDraft: (draft: Draft) => void
  /** Shows an edited transaction's new values in every list that has it. */
  replaceTransaction: (item: TransactionSummary) => void
  /** Adds the next rows to a transactions list (a message's part at `partIndex`). */
  extendList: (messageId: string, partIndex: number, page: TransactionsPage) => void
  /** Older messages exist on the server that aren't loaded yet. */
  hasEarlier: boolean
  loadingEarlier: boolean
  earlierFailed: boolean
  loadEarlier: () => Promise<void>
}

export function useWebChat(): WebChatState {
  const [messages, setMessages] = useState<ChatMessageView[]>([])
  const [loadingHistory, setLoadingHistory] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hasEarlier, setHasEarlier] = useState(false)
  const [loadingEarlier, setLoadingEarlier] = useState(false)
  const [earlierFailed, setEarlierFailed] = useState(false)
  const nextPendingId = useRef(0)
  const earlierRequest = useRef(false)
  const flushing = useRef(false)

  function pendingId(): string {
    nextPendingId.current += 1
    return `pending-${Date.now()}-${nextPendingId.current}`
  }

  // What was waiting to send when the page closed comes back, still waiting.
  useEffect(() => {
    const queued = readOutbox()
    if (queued.length === 0) return
    setMessages((current) => [
      ...current,
      ...queued.map((item) => ({ id: pendingId(), role: "USER" as const, content: item.content, createdAt: item.createdAt, clientId: item.clientId, waiting: true })),
    ])
  }, [])

  // Keep the stored queue in step with what's on screen.
  useEffect(() => {
    writeOutbox(messages)
  }, [messages])

  useEffect(() => {
    const controller = new AbortController()
    getWebChatHistory(controller.signal)
      .then((history) => {
        // Keep anything sent while history was loading after the saved messages.
        setMessages((current) => [...(history?.messages ?? []), ...current])
        setHasEarlier(Boolean(history?.hasMore))
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return
        // History is a convenience: chat still works without it.
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingHistory(false)
      })
    return () => controller.abort()
  }, [])

  /**
   * Sends one message and puts the reply after it. `existing` is a message
   * already on screen (waiting, or being retried) to send instead of adding one.
   */
  async function deliver(trimmed: string, clientId = newClientId(), photo?: PreparedPhoto, existing?: ChatMessageView) {
    const id = existing?.id ?? pendingId()
    const pending: ChatMessageView = existing
      ? { ...existing, waiting: false, failed: false }
      : {
          id,
          role: "USER",
          content: trimmed,
          createdAt: new Date().toISOString(),
          clientId,
          ...(photo && { parts: [{ type: "image" as const, thumb: photo.thumb }], photo }),
        }

    // No connection: show it as waiting; it goes when the connection comes back.
    if (offline()) {
      announce("You're offline. Waiting to send.")
      setMessages((current) =>
        existing ? current.map((message) => (message.id === id ? { ...pending, waiting: true } : message)) : [...current, { ...pending, waiting: true }],
      )
      return
    }

    setMessages((current) => (existing ? current.map((message) => (message.id === id ? pending : message)) : [...current, pending]))
    setSending(true)
    setError(null)

    try {
      const reply = photo ? await sendWebChatPhoto(photo, trimmed, clientId) : await sendWebChatMessage(trimmed, clientId)
      setMessages((current) => {
        // The reply goes where the message was, ahead of anything still waiting.
        const at = current.findIndex((message) => message.id === id)
        const rest = current.filter((message) => message.id !== id)
        const index = at === -1 ? rest.length : at
        // The sent bubble keeps its clientId, so it stays the same element on screen (no re-render flicker).
        return [...rest.slice(0, index), { ...reply.userMessage, clientId }, { ...reply.assistantMessage, fresh: true }, ...rest.slice(index)]
      })
      announce(spokenReply(reply.assistantMessage))
      // A quick save changed the numbers: the month glance should follow.
      if (reply.assistantMessage.parts?.some((part) => part.type === "drafts")) refreshFinancialData()
      const saved = reply.assistantMessage.parts?.some(
        (part) => part.type === "drafts" && part.drafts.some((draft) => draft.status === "CONFIRMED"),
      )
      if (saved) {
        noteSave()
        haptic("save")
      }
    } catch (caught: unknown) {
      // The connection dropped mid-send: wait for it rather than call it failed.
      const lost = offline() && !(caught instanceof ApiError && caught.status)
      setMessages((current) =>
        current.map((message) => (message.id === id ? { ...message, ...(lost ? { waiting: true } : { failed: true }) } : message)),
      )
      if (lost) announce("Waiting to send. It goes when you're back online.")
      else setError(chatError(caught))
    } finally {
      setSending(false)
    }
  }

  // Back online: send what was waiting, oldest first, one at a time.
  const messagesRef = useRef(messages)
  messagesRef.current = messages
  const flush = useCallback(async () => {
    if (flushing.current) return
    flushing.current = true
    try {
      for (;;) {
        if (offline()) return
        const next = messagesRef.current.find((message) => message.waiting)
        if (!next) return
        await deliverRef.current(next.content, next.clientId, next.photo, next)
        // Still waiting after a try: the connection went again; stop until it's back.
        if (messagesRef.current.find((message) => message.id === next.id)?.waiting) return
      }
    } finally {
      flushing.current = false
    }
  }, [])
  const deliverRef = useRef(deliver)
  deliverRef.current = deliver

  useEffect(() => {
    window.addEventListener("online", flush)
    return () => window.removeEventListener("online", flush)
  }, [flush])

  // Once history is in, anything restored from an earlier visit goes out (if online).
  useEffect(() => {
    if (!loadingHistory) void flush()
  }, [loadingHistory, flush])

  async function send(content: string) {
    const trimmed = content.trim()
    if (!trimmed || (sending && !offline())) return
    await deliver(trimmed)
  }

  async function sendPhoto(photo: PreparedPhoto, caption: string) {
    if (sending && !offline()) return
    await deliver(caption.trim(), undefined, photo)
  }

  async function retry(messageId: string) {
    if (sending) return
    const failed = messages.find(
      (message) => message.id === messageId && message.failed,
    )
    if (!failed) return
    setMessages((current) =>
      current.filter((message) => message.id !== messageId),
    )
    await deliver(failed.content, failed.clientId, failed.photo)
  }

  const replaceDraft = useCallback((draft: Draft) => {
    setMessages((current) =>
      current.map((message) =>
        message.parts?.some((part) => part.type === "drafts" && part.drafts.some((d) => d.id === draft.id))
          ? {
              ...message,
              parts: message.parts.map((part) =>
                part.type === "drafts"
                  ? { ...part, drafts: part.drafts.map((d) => (d.id === draft.id ? draft : d)) }
                  : part,
              ),
            }
          : message,
      ),
    )
  }, [])

  const replaceTransaction = useCallback((item: TransactionSummary) => {
    setMessages((current) =>
      current.map((message) =>
        message.parts?.some((part) => part.type === "transactions" && part.items.some((listed) => listed.id === item.id))
          ? {
              ...message,
              parts: message.parts.map((part) =>
                part.type === "transactions"
                  ? { ...part, items: part.items.map((listed) => (listed.id === item.id ? item : listed)) }
                  : part,
              ),
            }
          : message,
      ),
    )
  }, [])

  const extendList = useCallback((messageId: string, partIndex: number, page: TransactionsPage) => {
    setMessages((current) =>
      current.map((message) =>
        message.id === messageId && message.parts
          ? {
              ...message,
              parts: message.parts.map((part, index) => {
                if (index !== partIndex || part.type !== "transactions") return part
                const known = new Set(part.items.map((item) => item.id))
                // A row saved since the list came can shift the pages: skip what's already there.
                return { ...part, items: [...part.items, ...page.items.filter((item) => !known.has(item.id))], total: page.total, hasMore: page.hasMore }
              }),
            }
          : message,
      ),
    )
  }, [])

  const loadEarlier = useCallback(async () => {
    if (earlierRequest.current) return
    const oldest = messages.find((message) => !message.id.startsWith("pending-"))
    if (!oldest) return
    earlierRequest.current = true
    setLoadingEarlier(true)
    setEarlierFailed(false)
    try {
      const page = await getWebChatHistory(undefined, oldest.id)
      setMessages((current) => {
        const known = new Set(current.map((message) => message.id))
        return [...page.messages.filter((message) => !known.has(message.id)), ...current]
      })
      setHasEarlier(Boolean(page.hasMore))
    } catch {
      setEarlierFailed(true)
    } finally {
      earlierRequest.current = false
      setLoadingEarlier(false)
    }
  }, [messages])

  return {
    messages,
    loadingHistory,
    sending,
    error,
    send,
    sendPhoto,
    retry,
    replaceDraft,
    replaceTransaction,
    extendList,
    hasEarlier,
    loadingEarlier,
    earlierFailed,
    loadEarlier,
  }
}

function chatError(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) return "Authentication required"
  if (error instanceof ApiError) return error.message
  return "Couldn’t send that message."
}
