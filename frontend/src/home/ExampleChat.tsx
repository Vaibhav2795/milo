import { useEffect, useState } from "react"
import miloMark from "../../assets/images/milo.png"

type Exchange = { sent: string; reply: string; tag?: string }

const EXAMPLE: Exchange[] = [
  { sent: "450 swiggy", reply: "₹450 added to Swiggy", tag: "Food" },
  { sent: "kal 1200 bijli ka bill", reply: "₹1,200 added to Electricity", tag: "Bills · Yesterday" },
  { sent: "how much on food this month?", reply: "₹6,840 so far, 68% of your ₹10,000 Food budget." },
]

// Each message: sent, then Milo typing, then the reply. Plays once.
const SENT_AT = 500
const TYPING_AFTER = 350
const REPLY_AFTER = 1050
const NEXT_AFTER = 1500

/** The example conversation, played out once. Space for every line is held from the start. */
export function ExampleChat() {
  const [elapsed, setElapsed] = useState(() => (prefersReducedMotion() ? Infinity : 0))

  useEffect(() => {
    if (elapsed === Infinity) return
    // Each beat sets the timeline to exactly its own moment.
    const beats = [0, TYPING_AFTER, REPLY_AFTER].flatMap((offset) =>
      EXAMPLE.map((_, index) => SENT_AT + index * NEXT_AFTER + offset),
    )
    const ids = beats.map((at) => window.setTimeout(() => setElapsed(at), at))
    return () => ids.forEach((id) => window.clearTimeout(id))
    // Runs once on mount; `elapsed` only says whether to play at all.
  }, [])

  return (
    <ol className="auth-chat" aria-label="Example chat">
      {EXAMPLE.map((exchange, index) => {
        const start = SENT_AT + index * NEXT_AFTER
        const sent = elapsed >= start
        const typing = elapsed >= start + TYPING_AFTER && elapsed < start + REPLY_AFTER
        const replied = elapsed >= start + REPLY_AFTER

        return (
          <li key={exchange.sent} className="auth-exchange">
            <p className="auth-bubble-sent" data-shown={sent || undefined}>
              {exchange.sent}
            </p>
            <div className="auth-reply-row" data-shown={typing || replied || undefined}>
              <img src={miloMark} alt="" width={22} height={22} className="auth-reply-avatar" />
              <div className="auth-reply-slot">
                <p className="auth-bubble-reply" data-shown={replied || undefined}>
                  <span>{exchange.reply}</span>
                  {exchange.tag && <span className="auth-tag">{exchange.tag}</span>}
                </p>
                {typing && (
                  <span className="auth-typing" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                )}
              </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}


function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false
}

