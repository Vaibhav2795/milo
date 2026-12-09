import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import miloMark from "../../assets/images/milo.png"
import { useAuth } from "./useAuth"
import { getAuthProviders } from "../api/auth"
import { ApiError } from "../lib/apiClient"

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD = 8

type Mode = "login" | "signup"
type Field = "email" | "password" | "confirm"
type FormError = { message: string; field: Field | null }

const COPY = {
  login: {
    title: "Welcome back",
    subtitle: "Log in to pick up where you left off.",
    submit: "Continue",
    pending: "Logging in…",
  },
  signup: {
    title: "Create your account",
    subtitle: "Free to start. Setup takes a minute.",
    submit: "Create account",
    pending: "Creating account…",
  },
} as const

export function AuthPage() {
  const { login, register, startGoogleLogin } = useAuth()
  const [mode, setMode] = useState<Mode>("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [error, setError] = useState<FormError | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [googlePending, setGooglePending] = useState(false)
  const googleAvailable = useGoogleAvailable()

  const fields = {
    email: useRef<HTMLInputElement>(null),
    password: useRef<HTMLInputElement>(null),
    confirm: useRef<HTMLInputElement>(null),
  }

  const copy = COPY[mode]
  const busy = submitting || googlePending
  const passwordLongEnough = password.length >= MIN_PASSWORD

  function switchMode(next: Mode) {
    if (next === mode) return
    setMode(next)
    setError(null)
  }

  // Editing the field an error points at clears it: the message has done its job.
  function edit(field: Field, setter: (value: string) => void, value: string) {
    setter(value)
    if (error && (error.field === field || error.field === null)) setError(null)
  }

  // Point at the problem: shake the field and put the cursor in it.
  function fail(message: string, field: Field | null, shake: Field | null = field) {
    setError({ message, field })
    if (field) fields[field].current?.focus()
    if (shake) shakeElement(fields[shake].current)
  }

  function trackCapsLock(event: KeyboardEvent<HTMLInputElement>) {
    setCapsLock(event.getModifierState?.("CapsLock") ?? false)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmedEmail = email.trim()

    if (!EMAIL.test(trimmedEmail)) return fail("Enter a valid email address.", "email")
    if (!passwordLongEnough) return fail("Password must be at least 8 characters.", "password")
    if (mode === "signup" && password !== confirmPassword)
      return fail("Passwords do not match.", "confirm")

    setSubmitting(true)
    setError(null)

    try {
      if (mode === "login") {
        await login(trimmedEmail, password)
      } else {
        await register(trimmedEmail, password)
      }
    } catch (caught) {
      // A wrong password shakes the password field, as a Mac login does.
      const wrongPassword = caught instanceof ApiError && caught.status === 401
      fail(authErrorMessage(caught), null, wrongPassword ? "password" : null)
    } finally {
      setSubmitting(false)
    }
  }

  function continueWithGoogle() {
    setGooglePending(true)
    startGoogleLogin()
  }

  const invalid = (field: Field) => error?.field === field || undefined
  const describedBy = (field: Field) => (error?.field === field ? "auth-error" : undefined)

  return (
    <main className="auth-page">
      <header className="auth-intro auth-enter">
        <div className="auth-brand">
          <img src={miloMark} alt="" width={36} height={36} className="rounded-xl object-cover" />
          <span>Milo</span>
        </div>
        <h1 className="auth-headline">Your money, one message at a time.</h1>
        <p className="auth-lede">
          Type what you spent, like “450 Swiggy”, and Milo files it. Ask about your month the same
          way.
        </p>
      </header>

      <section className="auth-panel auth-enter" aria-labelledby="auth-title">
        <div className="auth-segmented" data-mode={mode}>
          <span className="auth-segmented-thumb" aria-hidden="true" />
          <button
            type="button"
            aria-pressed={mode === "login"}
            onClick={() => switchMode("login")}
            disabled={busy}
          >
            Log in
          </button>
          <button
            type="button"
            aria-pressed={mode === "signup"}
            onClick={() => switchMode("signup")}
            disabled={busy}
          >
            Sign up
          </button>
        </div>

        <div className="auth-heading auth-swap" key={mode}>
          <h2 id="auth-title">{copy.title}</h2>
          <p>{copy.subtitle}</p>
        </div>

        <form className="auth-form" noValidate onSubmit={(event) => void onSubmit(event)}>
          <label className="auth-label">
            Email
            <input
              ref={fields.email}
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@example.com"
              value={email}
              onChange={(event) => edit("email", setEmail, event.target.value)}
              className="field auth-input"
              aria-invalid={invalid("email")}
              aria-describedby={describedBy("email")}
              required
            />
          </label>

          <div className="auth-label-group">
            <label className="auth-label">
              Password
              <span className="relative block">
                <input
                  ref={fields.password}
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(event) => edit("password", setPassword, event.target.value)}
                  onKeyDown={trackCapsLock}
                  onKeyUp={trackCapsLock}
                  onBlur={() => setCapsLock(false)}
                  className="field auth-input pr-16"
                  aria-invalid={invalid("password")}
                  aria-describedby={describedBy("password")}
                  required
                />
                <button
                  type="button"
                  className="auth-reveal"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </span>
            </label>

            <Collapse open={mode === "signup"}>
              <p className="auth-hint" data-met={passwordLongEnough || undefined}>
                <CheckIcon />
                At least 8 characters
              </p>
            </Collapse>
            <Collapse open={capsLock}>
              <p className="auth-hint auth-hint-warn" role={capsLock ? "status" : undefined}>
                <CapsIcon />
                Caps Lock is on
              </p>
            </Collapse>
          </div>

          <Collapse open={mode === "signup"} gap>
            <label className="auth-label">
              Confirm password
              <input
                ref={fields.confirm}
                type={showPassword ? "text" : "password"}
                name="confirmPassword"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => edit("confirm", setConfirmPassword, event.target.value)}
                onKeyDown={trackCapsLock}
                onKeyUp={trackCapsLock}
                className="field auth-input"
                aria-invalid={invalid("confirm")}
                aria-describedby={describedBy("confirm")}
                required
              />
            </label>
          </Collapse>

          <Collapse open={error !== null} gap>
            <ErrorMessage message={error?.message ?? null} />
          </Collapse>

          <button
            type="submit"
            className="btn-primary auth-submit"
            disabled={busy}
            aria-busy={submitting || undefined}
          >
            {submitting ? (
              <>
                <span className="auth-spinner" aria-hidden="true" />
                {copy.pending}
              </>
            ) : (
              copy.submit
            )}
          </button>
        </form>

        <Collapse open={googleAvailable}>
          <div className="auth-divider">or</div>
          <button
            type="button"
            className="auth-google"
            onClick={continueWithGoogle}
            disabled={busy}
          >
            <GoogleMark />
            {googlePending ? "Continuing…" : "Continue with Google"}
          </button>
        </Collapse>
      </section>

      <section className="auth-showcase" aria-label="What Milo does">
        <ExampleChat />

        <ul className="auth-features">
          <li>
            <span className="auth-feature-icon" aria-hidden="true">
              <ChatIcon />
            </span>
            <span>
              <strong>Web or Telegram</strong>
              <span>The same chat, wherever you type.</span>
            </span>
          </li>
          <li>
            <span className="auth-feature-icon" aria-hidden="true">
              <LanguageIcon />
            </span>
            <span>
              <strong>Your language</strong>
              <span>English, Hindi, Hinglish and more.</span>
            </span>
          </li>
          <li>
            <span className="auth-feature-icon" aria-hidden="true">
              <TargetIcon />
            </span>
            <span>
              <strong>More than spending</strong>
              <span>Budgets, goals and repeating payments.</span>
            </span>
          </li>
        </ul>
      </section>
    </main>
  )
}

/**
 * Opens and closes its content by height, so nothing below jumps.
 * Closed content leaves the page once the motion ends; `gap` absorbs the form's
 * flex gap while closed, so the space closes along with the content.
 */
function Collapse({ open, gap, children }: { open: boolean; gap?: boolean; children: ReactNode }) {
  const [mounted, setMounted] = useState(open)
  const [expanded, setExpanded] = useState(open)

  useEffect(() => {
    if (open) {
      setMounted(true)
      // One frame closed first, so the opening is animated.
      const frame = requestAnimationFrame(() => setExpanded(true))
      return () => cancelAnimationFrame(frame)
    }
    setExpanded(false)
    const timer = window.setTimeout(() => setMounted(false), 320)
    return () => window.clearTimeout(timer)
  }, [open])

  if (!mounted) return null

  return (
    <div
      className="auth-collapse"
      data-open={expanded || undefined}
      data-gap={gap || undefined}
      inert={!open}
    >
      <div className="auth-collapse-inner">{children}</div>
    </div>
  )
}

/** Keeps the last message while the box closes, so the text doesn't vanish first. */
function ErrorMessage({ message }: { message: string | null }) {
  const [shown, setShown] = useState(message)
  if (message !== null && message !== shown) setShown(message)

  return (
    <p id="auth-error" role={message ? "alert" : undefined} className="auth-error">
      <AlertIcon />
      {shown}
    </p>
  )
}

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
function ExampleChat() {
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

/** Shows Google sign-in only when the server has it set up; hidden while unknown. */
function useGoogleAvailable(): boolean {
  const [available, setAvailable] = useState(false)

  useEffect(() => {
    let active = true
    getAuthProviders()
      .then((providers) => {
        if (active) setAvailable(providers.google)
      })
      .catch(() => {
        // Email sign-in still works; the Google button just stays hidden.
      })
    return () => {
      active = false
    }
  }, [])

  return available
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false
}

/** A short side-to-side shake: "not that". Skipped when motion is reduced. */
function shakeElement(element: HTMLElement | null) {
  if (!element || typeof element.animate !== "function" || prefersReducedMotion()) return
  element.animate(
    [
      { transform: "translateX(0)" },
      { transform: "translateX(-6px)" },
      { transform: "translateX(5px)" },
      { transform: "translateX(-3px)" },
      { transform: "translateX(2px)" },
      { transform: "translateX(0)" },
    ],
    { duration: 380, easing: "ease-out" },
  )
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
      <path
        className="auth-check-tick"
        d="M5 8.2l2 2 4-4.2"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function CapsIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 2.5L13 8H10.2v3.2H5.8V8H3L8 2.5z M5.8 13.5h4.4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}

function AlertIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 4.5v4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="8" cy="11.2" r="0.9" fill="currentColor" />
    </svg>
  )
}

function ChatIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
      <path
        d="M4 4.5h12a1.5 1.5 0 011.5 1.5v6.5a1.5 1.5 0 01-1.5 1.5H9l-4 3v-3H4A1.5 1.5 0 012.5 12.5V6A1.5 1.5 0 014 4.5z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function LanguageIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M2.5 10h15M10 2.5c2 2.2 3 4.7 3 7.5s-1 5.3-3 7.5c-2-2.2-3-4.7-3-7.5s1-5.3 3-7.5z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function TargetIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="10" cy="10" r="4" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="10" cy="10" r="1" fill="currentColor" />
    </svg>
  )
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  )
}

function authErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Something went wrong. Please try again."
  if (error.message === "Couldn’t reach the server.")
    return "Couldn’t reach Milo. Check your connection and try again."
  if (error.status === 401) return error.message || "Invalid email or password."
  if (error.status === 409) return error.message || "An account with this email already exists."
  if (error.status === 400) return error.message || "Check the email and password and try again."
  return "Something went wrong. Please try again."
}
