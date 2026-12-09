import { useEffect, useState, type FormEvent } from "react"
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
  },
  signup: {
    title: "Create your account",
    subtitle: "Free to start. Setup takes a minute.",
    submit: "Create account",
  },
} as const

export function AuthPage() {
  const { login, register, startGoogleLogin } = useAuth()
  const [mode, setMode] = useState<Mode>("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<FormError | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [googlePending, setGooglePending] = useState(false)
  const googleAvailable = useGoogleAvailable()

  const copy = COPY[mode]
  const busy = submitting || googlePending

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

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmedEmail = email.trim()

    if (!EMAIL.test(trimmedEmail)) {
      setError({ message: "Enter a valid email address.", field: "email" })
      return
    }

    if (password.length < MIN_PASSWORD) {
      setError({ message: "Password must be at least 8 characters.", field: "password" })
      return
    }

    if (mode === "signup" && password !== confirmPassword) {
      setError({ message: "Passwords do not match.", field: "confirm" })
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      if (mode === "login") {
        await login(trimmedEmail, password)
      } else {
        await register(trimmedEmail, password)
      }
    } catch (caught) {
      setError({ message: authErrorMessage(caught), field: null })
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
      <header className="auth-intro">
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

      <section className="auth-panel" aria-labelledby="auth-title">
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

        <div className="auth-heading">
          <h2 id="auth-title">{copy.title}</h2>
          <p>{copy.subtitle}</p>
        </div>

        <form className="auth-form" noValidate onSubmit={(event) => void onSubmit(event)}>
          <label className="auth-label">
            Email
            <input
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

          <label className="auth-label">
            Password
            <span className="relative block">
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder={mode === "signup" ? "At least 8 characters" : undefined}
                value={password}
                onChange={(event) => edit("password", setPassword, event.target.value)}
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

          {mode === "signup" && (
            <label className="auth-label auth-reveal-in">
              Confirm password
              <input
                type={showPassword ? "text" : "password"}
                name="confirmPassword"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => edit("confirm", setConfirmPassword, event.target.value)}
                className="field auth-input"
                aria-invalid={invalid("confirm")}
                aria-describedby={describedBy("confirm")}
                required
              />
            </label>
          )}

          {error && (
            <p id="auth-error" role="alert" className="auth-error">
              {error.message}
            </p>
          )}

          <button type="submit" className="btn-primary auth-submit" disabled={busy}>
            {submitting ? "Please wait…" : copy.submit}
          </button>
        </form>

        {googleAvailable && (
          <div className="auth-reveal-in">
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
          </div>
        )}
      </section>

      <section className="auth-showcase" aria-label="What Milo does">
        <ol className="auth-chat" aria-label="Example chat">
          <ChatExchange
            sent="450 swiggy"
            reply="₹450 added to Swiggy"
            tag="Food"
          />
          <ChatExchange
            sent="kal 1200 bijli ka bill"
            reply="₹1,200 added to Electricity"
            tag="Bills · Yesterday"
          />
          <ChatExchange
            sent="how much on food this month?"
            reply="₹6,840 so far, 68% of your ₹10,000 Food budget."
          />
        </ol>

        <ul className="auth-features">
          <li>
            <strong>Web or Telegram</strong>
            <span>The same chat, wherever you type.</span>
          </li>
          <li>
            <strong>Your language</strong>
            <span>English, Hindi, Hinglish and more.</span>
          </li>
          <li>
            <strong>More than spending</strong>
            <span>Budgets, goals and repeating payments.</span>
          </li>
        </ul>
      </section>
    </main>
  )
}

function ChatExchange({ sent, reply, tag }: { sent: string; reply: string; tag?: string }) {
  return (
    <li className="auth-exchange">
      <p className="auth-bubble-sent">{sent}</p>
      <p className="auth-bubble-reply">
        <span>{reply}</span>
        {tag && <span className="auth-tag">{tag}</span>}
      </p>
    </li>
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
