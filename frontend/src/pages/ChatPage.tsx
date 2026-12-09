import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FC } from "react"
import miloMark from "../../assets/images/milo.png"
import { Composer, type ComposerHandle } from "../components/chat/Composer"
import { DraftCard } from "../components/chat/DraftCard"
import { copyText, MessageMenu, type MessageAction } from "../components/chat/MessageMenu"
import { ListCard } from "../components/chat/ListCard"
import { NextSteps, nextSteps, type NextStep } from "../components/chat/NextSteps"
import { SummaryCard } from "../components/chat/SummaryCard"
import { Thinking } from "../components/chat/Thinking"
import { TransactionsCard } from "../components/chat/TransactionsCard"
import { ChatSkeleton } from "../components/Skeleton"
import { useToast } from "../components/Toast"
import TransactionDetail from "../components/transactions/TransactionDetail"
import { useCategories } from "../hooks/useCategories"
import { useVoiceNote } from "../hooks/useVoiceNote"
import { useWebChat, type ChatMessageView } from "../hooks/useWebChat"
import { getDraft, moreTransactions } from "../api/chat"
import { deleteTransaction } from "../api/transactions"
import { subscribeAsk } from "../lib/askMilo"
import { HINT_SAVES, savesSeen } from "../lib/feedback"
import { CardLanguageContext } from "../lib/cardWords"
import { PhotoError, preparePhoto, type PreparedPhoto } from "../lib/photo"
import { refreshFinancialData } from "../lib/refreshData"
import { motionAllowed } from "../lib/spring"
import { clearShareMarker, forgetShared, takeShared } from "../lib/sharedInbox"
import type { Category } from "../types/category"
import type { ChatPart, Draft } from "../types/chat"

/**
 * Starters. Anything that would save something fills the box so it can be
 * changed first; questions are asked straight away.
 */
type Suggestion = { label: string; detail: string } & ({ prompt: string; send: boolean } | { action: "photo" | "paste" })

const SUGGESTIONS: Suggestion[] = [
  { label: "Log an expense", detail: "“Spent 450 on Swiggy”", prompt: "Spent 450 on Swiggy", send: false },
  { label: "How's my month?", detail: "“How's my month going?”", prompt: "How's my month going?", send: true },
  { label: "Snap a receipt", detail: "Or a UPI payment screen", action: "photo" },
  { label: "Paste a bank SMS", detail: "One or several at once", action: "paste" },
]

export default function ChatPage() {
  const { messages, loadingHistory, sending, error, send, sendPhoto, retry, replaceDraft, replaceTransaction, extendList, hasEarlier, loadingEarlier, earlierFailed, loadEarlier } =
    useWebChat()
  const { categories } = useCategories()
  const toast = useToast()
  const [text, setText] = useState("")
  const [openTransaction, setOpenTransaction] = useState<string | null>(null)
  const [removed, setRemoved] = useState<Set<string>>(() => new Set())
  /** The transaction just edited in the details sheet: its row flashes once. */
  const [changed, setChanged] = useState<string | null>(null)
  useEffect(() => {
    if (!changed) return
    const timer = window.setTimeout(() => setChanged(null), 1600)
    return () => window.clearTimeout(timer)
  }, [changed])
  const composer = useRef<ComposerHandle>(null)
  // A voice note becomes text in the box, to check before sending: amounts matter.
  const voice = useVoiceNote({
    onText: (heard) => {
      setText(heard)
      requestAnimationFrame(() => composer.current?.focus())
    },
    onError: (message) => toast.show(message),
  })
  const scroller = useRef<HTMLDivElement>(null)
  const topSentinel = useRef<HTMLDivElement>(null)
  const firstLoad = useRef(true)
  /** Distance from the bottom before older messages were added above, to keep the view still. */
  const keepFromBottom = useRef<number | null>(null)
  const [awayFromLatest, setAwayFromLatest] = useState(false)
  const content = useRef<HTMLDivElement>(null)
  /** At the latest message: keep it in view when something above grows (a photo loading, a card opening). */
  const pinned = useRef(true)
  const lastTop = useRef(0)
  const latestId = messages.at(-1)?.id
  const oldestId = messages[0]?.id

  // Land at the latest message instantly on load; glide to new ones after that.
  // Keyed on the newest message, so older pages arriving above don't pull the view down.
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el || loadingHistory) return
    const behavior: ScrollBehavior = firstLoad.current || !motionAllowed() ? "auto" : "smooth"
    firstLoad.current = false
    pinned.current = true
    el.scrollTo?.({ top: el.scrollHeight, behavior })
  }, [latestId, sending, error, loadingHistory])

  // Older messages went in above: put the view back where the reader was.
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el || keepFromBottom.current === null) return
    el.scrollTop = el.scrollHeight - keepFromBottom.current
    keepFromBottom.current = null
  }, [oldestId])

  const earlier = useCallback(() => {
    const el = scroller.current
    if (!el || !hasEarlier || loadingEarlier) return
    keepFromBottom.current = el.scrollHeight - el.scrollTop
    void loadEarlier()
  }, [hasEarlier, loadingEarlier, loadEarlier])

  // Fetch the previous page a little before the reader reaches the top.
  useEffect(() => {
    const root = scroller.current
    const target = topSentinel.current
    if (!root || !target || !hasEarlier || earlierFailed || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && earlier(), {
      root,
      rootMargin: "600px 0px 0px 0px",
    })
    observer.observe(target)
    return () => observer.disconnect()
  }, [hasEarlier, earlierFailed, earlier])

  useEffect(() => {
    const el = scroller.current
    const inner = content.current
    if (!el || !inner || typeof ResizeObserver === "undefined") return
    const stick = () => {
      if (pinned.current && keepFromBottom.current === null) el.scrollTop = el.scrollHeight
    }
    // The content growing, and the conversation's own window shrinking: the keyboard
    // coming up (or the box growing) must not hide the latest message or the loader.
    const observer = new ResizeObserver(stick)
    observer.observe(inner)
    observer.observe(el)
    const viewport = window.visualViewport
    viewport?.addEventListener("resize", stick)
    return () => {
      observer.disconnect()
      viewport?.removeEventListener("resize", stick)
    }
  }, [])

  function onScroll() {
    const el = scroller.current
    if (!el) return
    // Only the reader moving up lets go: content growing below (a photo loading) isn't them leaving.
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48
    pinned.current = atBottom || (pinned.current && el.scrollTop >= lastTop.current)
    lastTop.current = el.scrollTop
    setAwayFromLatest(el.scrollHeight - el.scrollTop - el.clientHeight > el.clientHeight * 1.5)
  }

  /** Far back, a long smooth scroll drags: cut to a screen away, then glide the rest. */
  function toLatest() {
    const el = scroller.current
    if (!el) return
    const bottom = el.scrollHeight - el.clientHeight
    if (bottom - el.scrollTop > el.clientHeight * 2) el.scrollTop = bottom - el.clientHeight
    el.scrollTo?.({ top: el.scrollHeight, behavior: motionAllowed() ? "smooth" : "auto" })
  }

  useEffect(() => {
    composer.current?.focus()
  }, [])

  // A photo waiting in the composer, already shrunk for sending.
  const [photo, setPhoto] = useState<PreparedPhoto | null>(null)

  async function submit(content = text) {
    setText("")
    if (photo && content === text) {
      const attached = photo
      setPhoto(null)
      await sendPhoto(attached, content)
      return
    }
    await send(content)
  }

  async function attach(file: File) {
    try {
      setPhoto(await preparePhoto(file))
      composer.current?.focus()
    } catch (caught) {
      toast.show(caught instanceof PhotoError ? caught.message : "That photo couldn't be opened.")
    }
  }

  /** Puts the clipboard's text in the box to check before sending; or says how to paste. */
  async function pasteSms() {
    try {
      const copied = (await navigator.clipboard?.readText())?.trim()
      if (copied) {
        setText(copied)
        requestAnimationFrame(() => composer.current?.focus())
        return
      }
    } catch {
      // Clipboard reading is refused in some browsers: fall through to the hint.
    }
    composer.current?.focus()
    toast.show("Copy the SMS from your messages app, then paste it in the box.")
  }

  // Shared from another app: a photo goes in as an attachment (its text as the
  // note), text goes in the box. Nothing is sent until the user taps Send.
  const attachRef = useRef(attach)
  attachRef.current = attach
  useEffect(() => {
    let live = true
    void takeShared().then((shared) => {
      clearShareMarker()
      if (!live || !shared) return
      forgetShared()
      if (shared.photo) {
        void attachRef.current(shared.photo)
        if (shared.text) setText(shared.text.slice(0, 500))
      } else if (shared.text) {
        setText(shared.text)
        requestAnimationFrame(() => composer.current?.focus())
      }
    })
    return () => {
      live = false
    }
  }, [])

  /** After an edit in the details sheet, the cards showing that transaction catch up. */
  async function deleteSaved(draft: Draft) {
    const id = draft.transactionId
    if (!id) return
    try {
      await deleteTransaction(id)
      setRemoved((current) => new Set(current).add(id))
      refreshFinancialData()
      toast.show("Transaction deleted")
    } catch {
      toast.show("That didn't go through. Try again.")
    }
  }

  async function refreshCardsFor(transactionId: string) {
    const ids = messages.flatMap((message) =>
      (message.parts ?? []).flatMap((part) =>
        part.type === "drafts" ? part.drafts.filter((draft) => draft.transactionId === transactionId).map((draft) => draft.id) : [],
      ),
    )
    for (const id of new Set(ids)) {
      try {
        replaceDraft(await getDraft(id))
      } catch {
        // The card keeps what it showed; a reload shows the change.
      }
    }
  }

  // The month glance in the top bar asks here.
  const submitRef = useRef(submit)
  submitRef.current = submit
  useEffect(() => subscribeAsk((prompt) => void submitRef.current(prompt)), [])

  function pick(step: NextStep) {
    if ("openTransaction" in step) setOpenTransaction(step.openTransaction)
    else suggest(step)
  }

  function suggest(suggestion: Suggestion | NextStep) {
    if ("action" in suggestion) {
      if (suggestion.action === "photo") composer.current?.pickPhoto()
      else void pasteSms()
      return
    }
    if ("openTransaction" in suggestion) return
    if (suggestion.send) {
      void submit(suggestion.prompt)
    } else {
      setText(suggestion.prompt)
      composer.current?.focus()
    }
  }

  const empty = !loadingHistory && messages.length === 0
  const last = messages.at(-1)
  const steps = last && !sending && !error ? nextSteps(last) : []

  return (
    <main className="flex-1 flex flex-col min-h-0">
      <div ref={scroller} onScroll={onScroll} className="below-top-bar flex-1 overflow-y-auto" aria-live="off">
        <div ref={content} className="mx-auto w-full flex flex-col gap-5 px-4 pt-4 pb-6" style={{ maxWidth: "720px" }}>
          <div ref={topSentinel} aria-hidden="true" />
          {hasEarlier && (loadingEarlier || earlierFailed) && (
            <div className="flex justify-center" role="status">
              {earlierFailed ? (
                <button type="button" onClick={earlier} className="btn-ghost rounded-xl px-3 py-1.5 font-semibold" style={{ fontSize: "var(--text-ui)" }}>
                  Couldn't load earlier messages · Retry
                </button>
              ) : (
                <span className="flex items-center gap-2 text-muted" style={{ fontSize: "var(--text-ui)" }}>
                  <span className="spinner" aria-hidden="true" />
                  Loading earlier messages…
                </span>
              )}
            </div>
          )}
          {!hasEarlier && !loadingHistory && messages.length > 0 && (
            <p className="text-center text-subtle pt-2" style={{ fontSize: "var(--text-2xs)" }}>
              This is the start of your chat with Milo.
            </p>
          )}
          {loadingHistory && messages.length === 0 && <ChatSkeleton />}

          {empty && (
            <section className="welcome flex flex-col items-center text-center pt-[12vh] pb-4" aria-labelledby="welcome-title">
              <img src={miloMark} alt="" width={56} height={56} className="rounded-2xl" />
              <h1
                id="welcome-title"
                className="mt-4 font-bold text-foreground"
                style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title)", letterSpacing: "var(--tracking-display)" }}
              >
                Hi, I'm Milo
              </h1>
              <p className="mt-1.5 text-muted" style={{ maxWidth: "26rem" }}>
                Tell me what you spent or earned, in any language, or ask me about your money.
              </p>
              <div className="grid grid-cols-2 gap-2 mt-6 w-full" style={{ maxWidth: "28rem" }}>
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion.label}
                    type="button"
                    disabled={sending}
                    onClick={() => suggest(suggestion)}
                    className="suggestion rounded-2xl px-3.5 py-3 text-left disabled:opacity-60"
                  >
                    <span className="block font-semibold text-foreground" style={{ fontSize: "var(--text-ui)" }}>
                      {suggestion.label}
                    </span>
                    <span className="block text-muted truncate" style={{ fontSize: "var(--text-ui)" }}>
                      {suggestion.detail}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {!empty && <h1 className="sr-only">Chat with Milo</h1>}

          {/* One section per day; its date sticks to the top while you scroll through that day. */}
          {byDay(messages).map((day) => (
            <section key={day.label} className="day-group flex flex-col gap-5" aria-label={day.label}>
              <DayDivider label={day.label} />
              {day.messages.map((message) => (
                <MessageView
                  key={message.clientId ?? message.id}
                  message={message}
                  categories={categories}
                  removed={removed}
                  changed={changed}
                  sending={sending}
                  onRetry={() => void retry(message.id)}
                  onDraftChange={(draft: Draft) => {
                    replaceDraft(draft)
                  }}
                  onOpenTransaction={setOpenTransaction}
                  onDeleteSaved={(draft) => void deleteSaved(draft)}
                  onSendAgain={(content) => void submit(content)}
                  onMoreTransactions={async (index, part) => {
                    if (!part.query) return
                    // Rows deleted since are gone from the server too: start after what's still there.
                    const offset = part.items.filter((item) => !removed.has(item.id)).length
                    extendList(message.id, index, await moreTransactions(part.query, offset))
                  }}
                />
              ))}
            </section>
          ))}

          {steps.length > 0 && <NextSteps key={last!.id} steps={steps} disabled={sending} onPick={pick} />}

          {sending && <Thinking about={thinkingAbout(messages)} />}
          {error && (
            <p className="text-danger" role="alert" style={{ fontSize: "var(--text-ui)" }}>
              {error}
            </p>
          )}
        </div>
      </div>

      <div className="composer-dock px-3 sm:px-4">
        {awayFromLatest && (
          <button type="button" onClick={toLatest} className="jump-latest rounded-full flex items-center gap-1.5 px-3.5 py-2 font-semibold">
            <svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M10 4v12M4.5 10.5L10 16l5.5-5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Jump to latest
          </button>
        )}
        <div className="mx-auto w-full" style={{ maxWidth: "720px" }}>
          <Composer
            ref={composer}
            value={text}
            onChange={setText}
            onSend={() => void submit()}
            onSendText={(command) => void submit(command)}
            attachment={photo}
            onAttach={(file) => void attach(file)}
            onClearAttachment={() => setPhoto(null)}
            disabled={sending}
            voice={voice}
          />
          {/* Once someone has seen a few saves, they know; the hint makes way. */}
          {savesSeen() < HINT_SAVES && (
            <p className="text-center text-subtle mt-2 hidden sm:block" style={{ fontSize: "var(--text-2xs)" }}>
              Milo saves clear entries straight away. You can undo any of them.
            </p>
          )}
        </div>
      </div>

      {openTransaction && (
        <TransactionDetail
          transactionId={openTransaction}
          categories={categories}
          onClose={() => setOpenTransaction(null)}
          onChanged={(note, updated) => {
            const id = openTransaction
            if (!updated) setRemoved((current) => new Set(current).add(id))
            setOpenTransaction(null)
            refreshFinancialData()
            if (note) toast.show(note)
            if (updated) {
              // Every list and card showing it takes the new values, and the row flashes so the change is seen.
              replaceTransaction({
                id: updated.id,
                type: updated.type,
                amount: updated.amount,
                merchant: updated.merchant,
                category: updated.category?.name ?? null,
                date: updated.transactionDate,
              })
              setChanged(id)
              void refreshCardsFor(id)
            }
          }}
        />
      )}
    </main>
  )
}

const MessageView: FC<{
  message: ChatMessageView
  categories: Category[]
  removed: Set<string>
  changed: string | null
  sending: boolean
  onRetry: () => void
  onDraftChange: (draft: Draft) => void
  onOpenTransaction: (id: string) => void
  onDeleteSaved: (draft: Draft) => void
  onSendAgain: (content: string) => void
  onMoreTransactions: (partIndex: number, part: Extract<ChatPart, { type: "transactions" }>) => Promise<void>
}> = ({ message, categories, removed, changed, sending, onRetry, onDraftChange, onOpenTransaction, onDeleteSaved, onSendAgain, onMoreTransactions }) => {
  const [showTime, setShowTime] = useState(false)
  const toast = useToast()
  const copy: MessageAction = {
    label: "Copy",
    onSelect: () => void copyText(message.content).then((done) => toast.show(done ? "Copied" : "Couldn't copy that.")),
  }
  if (message.role === "USER") {
    const menu: MessageAction[] = []
    if (message.content) menu.push(copy)
    if (message.failed) menu.push({ label: "Retry", onSelect: onRetry })
    else if (message.content && !photoOf(message) && !message.id.startsWith("pending-") && !sending)
      menu.push({ label: "Send again", onSelect: () => onSendAgain(message.content) })
    return (
      // Only a message being sent rises in: history and the saved copy stay still.
      <div className={`${message.id.startsWith("pending-") ? "chat-enter " : ""}flex flex-col items-end`}>
        {/* The time sits beside the bubble: shown on hover, or toggled with a tap on phones. */}
        <div className="message-row flex items-center justify-end gap-2 w-full" data-show-time={showTime || undefined}>
          {!message.id.startsWith("pending-") && (
            <time dateTime={message.createdAt} className="message-time text-subtle tabular-nums shrink-0">
              {timeLabel(message.createdAt)}
            </time>
          )}
          <div className="sent-column flex flex-col items-end gap-1.5 min-w-0" style={{ opacity: message.failed || message.waiting ? 0.6 : 1 }}>
            <MessageMenu actions={menu} align="end" className="flex flex-col items-end gap-1.5 max-w-full">
            {photoOf(message) && (
              <img
                src={photoOf(message)}
                alt="Photo you sent"
                className="sent-photo rounded-2xl"
                onClick={() => setShowTime((value) => !value)}
              />
            )}
            {message.content && (
              <p dir="auto" className="user-bubble rounded-3xl px-4 py-2.5 whitespace-pre-wrap" onClick={() => setShowTime((value) => !value)}>
                {message.content}
              </p>
            )}
            </MessageMenu>
          </div>
        </div>
        {message.waiting && (
          <p className="waiting-note mt-1 flex items-center gap-1 text-muted" style={{ fontSize: "var(--text-2xs)" }} role="status">
            <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true">
              <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <path d="M8 4.75V8l2.25 1.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            Waiting to send · goes when you're back online
          </p>
        )}
        {message.failed && (
          <button
            type="button"
            disabled={sending}
            onClick={onRetry}
            className="mt-1 font-semibold text-danger disabled:opacity-60"
            style={{ fontSize: "var(--text-ui)" }}
          >
            Not sent · Retry
          </button>
        )}
      </div>
    )
  }

  return (
    <CardLanguageContext.Provider value={message.language}>
      <div className={`${message.fresh ? "chat-enter " : ""}flex flex-col gap-3 items-stretch`}>
        {!speaksThroughCards(message) && (
          <MessageMenu actions={[copy]} align="start">
            {/* dir="auto": Urdu reads right to left, everything else left to right. */}
            <p dir="auto" className="assistant-text whitespace-pre-wrap text-foreground">{message.content}</p>
          </MessageMenu>
        )}
        {message.parts?.map((part, index) => {
          if (part.type === "drafts") {
            return (
              <div key={index} className="card-stack flex flex-col gap-2">
                {part.drafts.map((draft) => (
                  <DraftCard
                    key={draft.id}
                    draft={draft}
                    categories={categories}
                    onChange={onDraftChange}
                    onOpen={(saved) => saved.transactionId && onOpenTransaction(saved.transactionId)}
                    removed={draft.transactionId !== null && removed.has(draft.transactionId)}
                    onDelete={onDeleteSaved}
                    fresh={message.fresh}
                  />
                ))}
              </div>
            )
          }
          if (part.type === "summary") {
            return (
              <div key={index} className="card-stack">
                <SummaryCard {...part} />
              </div>
            )
          }
          if (part.type === "transactions") {
            return (
              <div key={index} className="card-stack">
                <TransactionsCard
                  {...part}
                  removed={removed}
                  changed={changed}
                  onOpen={onOpenTransaction}
                  onMore={part.hasMore && part.query ? () => onMoreTransactions(index, part) : undefined}
                />
              </div>
            )
          }
          if (part.type === "image") return null
          return (
            <div key={index} className="card-stack">
              <ListCard part={part} />
            </div>
          )
        })}
      </div>
    </CardLanguageContext.Provider>
  )
}

/**
 * Milo's line beside cards is a fixed one ("Saved ₹450 at Swiggy.", "Is this
 * right?"). Once every card has settled, the cards say it, so the line goes:
 * a quick save is one row, and nothing above a card is left out of date.
 * With several cards the line stays: it counts what was saved and says what
 * was left out ("1 was already saved").
 */
/** What Milo is working on, for the shape of the wait. A photo comes back as cards to check, whatever its note says. */
function thinkingAbout(messages: ChatMessageView[]): string {
  const sent = [...messages].reverse().find((message) => message.role === "USER")
  if (!sent || photoOf(sent)) return ""
  return sent.content
}

export function speaksThroughCards(message: ChatMessageView): boolean {
  const parts = message.parts ?? []
  return (
    parts.length === 1 &&
    parts[0]!.type === "drafts" &&
    parts[0]!.drafts.length === 1 &&
    parts[0]!.drafts[0]!.status !== "PROPOSED"
  )
}

function photoOf(message: ChatMessageView): string | undefined {
  const part = message.parts?.find((item) => item.type === "image")
  return part?.type === "image" ? part.thumb : undefined
}

/** "9:41 pm", in the reader's clock. */
export function timeLabel(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })
}

/** "Today", "Yesterday", "Mon, 1 Dec", or with the year when it isn't this year. */
export function dayLabel(iso: string, now = new Date()): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((startOf(now) - startOf(date)) / 86_400_000)
  if (days === 0) return "Today"
  if (days === 1) return "Yesterday"
  return date.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  })
}

/** Messages in a row that share a day, in order. */
export function byDay<T extends { createdAt: string }>(messages: T[]): { label: string; messages: T[] }[] {
  const days: { label: string; messages: T[] }[] = []
  for (const message of messages) {
    const label = dayLabel(message.createdAt)
    const current = days.at(-1)
    if (current && current.label === label) current.messages.push(message)
    else days.push({ label, messages: [message] })
  }
  return days
}

const DayDivider: FC<{ label: string }> = ({ label }) => (
  <h2 className="day-divider flex justify-center pointer-events-none">
    <span className="day-chip text-muted font-semibold rounded-full px-3 py-1" style={{ fontSize: "var(--text-2xs)", letterSpacing: "var(--tracking-label)" }}>
      {label}
    </span>
  </h2>
)
