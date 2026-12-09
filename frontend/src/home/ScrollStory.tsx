import { useEffect, useLayoutEffect, useRef, useState } from "react"
import miloMark from "../../assets/images/milo.png"

type Beat = {
  title: string
  body: string
  sent: string
  /** A pasted bank message: smaller, quieter text. */
  sms?: boolean
  reply: string
  tag?: string
}

const STORY: Beat[] = [
  {
    title: "Type it",
    body: "A few words is enough. Amount and place, in any order. It’s saved the moment you send it.",
    sent: "450 swiggy",
    reply: "₹450 added to Swiggy",
    tag: "Food",
  },
  {
    title: "Say it your way",
    body: "Hinglish, Hindi, “kal” for yesterday. Milo gets the date and the category right.",
    sent: "kal 1200 bijli ka bill",
    reply: "₹1,200 added to Electricity",
    tag: "Bills · Yesterday",
  },
  {
    title: "Paste a bank SMS",
    body: "Copy the debit message from your bank. The amount, merchant and date come straight out of it.",
    sent: "Rs.2,340.00 debited from A/c XX4821 on 08-Dec to AMAZON PAY via UPI.",
    sms: true,
    reply: "₹2,340 added to Amazon",
    tag: "Shopping · 8 Dec",
  },
  {
    title: "Ask anything",
    body: "Where did it go? Am I on budget? Ask in plain words and get a straight answer.",
    sent: "how much on food this month?",
    reply: "₹6,840 so far, 68% of your ₹10,000 Food budget.",
  },
]

/** How long Milo "types" before the reply lands. */
const TYPING_MS = 700

/**
 * How it works, told by scrolling: the phone stays put while the steps pass,
 * and each step you reach plays its exchange. Scrolling back undoes it, so the
 * chat always matches the step being read.
 */
export function ScrollStory() {
  const [active, setActive] = useState(-1)
  // Replies shown up to this step; the active one waits for Milo to "type".
  const [repliedThrough, setRepliedThrough] = useState(-1)
  const stepRefs = useRef<(HTMLDivElement | null)[]>([])
  const screenRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const exchangeRefs = useRef<(HTMLLIElement | null)[]>([])
  const [offset, setOffset] = useState(0)

  // The step whose text crosses the reading line is the active one. On phones the
  // line sits lower, below the pinned phone, so the text being read is visible.
  useEffect(() => {
    const steps = stepRefs.current.filter((step): step is HTMLDivElement => step !== null)
    if (typeof IntersectionObserver !== "function") {
      setActive(STORY.length - 1)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.index))
        }
      },
      { rootMargin: isWide() ? "-48% 0px -48% 0px" : "-64% 0px -32% 0px" },
    )
    steps.forEach((step) => observer.observe(step))
    return () => observer.disconnect()
  }, [])

  // Going forward: earlier replies are already there, the new one is typed.
  // Going back: the step you return to is shown complete, nothing replays.
  useEffect(() => {
    if (active < 0) return
    if (prefersReducedMotion()) {
      setRepliedThrough(active)
      return
    }
    setRepliedThrough((current) => (active <= current ? active : active - 1))
    const timer = window.setTimeout(() => setRepliedThrough(active), TYPING_MS)
    return () => window.clearTimeout(timer)
  }, [active])

  // Keep the newest message at the bottom of the screen, like a chat scrolling up.
  useLayoutEffect(() => {
    const screen = screenRef.current
    const latest = exchangeRefs.current[active]
    if (!screen || !latest) {
      setOffset(0)
      return
    }
    const measure = () => {
      const bottom = latest.offsetTop + latest.offsetHeight + 20
      setOffset(Math.max(0, bottom - screen.clientHeight))
    }
    measure()
    if (typeof ResizeObserver !== "function") return
    const watch = new ResizeObserver(measure)
    watch.observe(screen)
    return () => watch.disconnect()
  }, [active])

  return (
    <div className="story">
      <ol className="story-steps">
        {STORY.map((beat, index) => (
          <li key={beat.title} data-active={index === active || undefined} className="story-step">
            <div
              ref={(element) => {
                stepRefs.current[index] = element
              }}
              data-index={index}
              className="story-step-text"
            >
              <span className="story-step-number" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3>{beat.title}</h3>
              <p>{beat.body}</p>
              <p className="sr-only">
                For example, you send “{beat.sent}” and Milo replies “{beat.reply}”.
              </p>
            </div>
          </li>
        ))}
      </ol>

      <div className="story-device-wrap" aria-hidden="true">
        <div className="home-device story-device">
          <div className="home-device-bar">
            <img src={miloMark} alt="" width={28} height={28} />
            <span>
              <strong>Milo</strong>
              <small>{active >= 0 && repliedThrough < active ? "typing…" : "Your money, in chat"}</small>
            </span>
          </div>
          <div className="story-screen" ref={screenRef}>
            <ol className="story-list" ref={listRef} style={{ transform: `translateY(${-offset}px)` }}>
              {STORY.map((beat, index) => {
                const sent = index <= active
                const replied = index <= repliedThrough && sent
                const typing = sent && !replied
                return (
                  <li
                    key={beat.title}
                    ref={(element) => {
                      exchangeRefs.current[index] = element
                    }}
                    className="auth-exchange story-exchange"
                  >
                    <p className={`auth-bubble-sent${beat.sms ? " story-sms" : ""}`} data-shown={sent || undefined}>
                      {beat.sent}
                    </p>
                    <div className="auth-reply-row" data-shown={sent || undefined}>
                      <img src={miloMark} alt="" width={22} height={22} className="auth-reply-avatar" />
                      <div className="auth-reply-slot">
                        <p className="auth-bubble-reply" data-shown={replied || undefined}>
                          <span>{beat.reply}</span>
                          {beat.tag && <span className="auth-tag">{beat.tag}</span>}
                        </p>
                        {typing && (
                          <span className="auth-typing">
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
          </div>
          <div className="story-composer">
            <span>Message Milo…</span>
          </div>
        </div>
      </div>
    </div>
  )
}

function isWide(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(min-width: 960px)").matches
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false
}
