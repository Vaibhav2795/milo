import { useState, type FormEvent } from "react"
import miloMark from "../../assets/images/milo.png"
import { useAuth } from "./useAuth"
import { ApiError } from "../lib/apiClient"

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD = 8

type Mode = "login" | "signup"

export function AuthPage() {
  const { login, register, startGoogleLogin } = useAuth()
  const [mode, setMode] = useState<Mode>("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [googlePending, setGooglePending] = useState(false)

  function switchMode(next: Mode) {
    setMode(next)
    setError(null)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmedEmail = email.trim()

    if (!EMAIL.test(trimmedEmail)) {
      setError("Enter a valid email address.")
      return
    }

    if (password.length < MIN_PASSWORD) {
      setError("Password must be at least 8 characters.")
      return
    }

    if (mode === "signup" && password !== confirmPassword) {
      setError("Passwords do not match.")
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
      setError(authErrorMessage(caught))
    } finally {
      setSubmitting(false)
    }
  }

  function continueWithGoogle() {
    setGooglePending(true)
    startGoogleLogin()
  }

  return (
    <main
      className='min-h-screen flex items-center justify-center px-4 py-10'
      style={{ background: "var(--color-background)" }}
    >
      <div
        className='w-full rounded-3xl p-6 sm:p-8'
        style={{
          maxWidth: "420px",
          background: "var(--color-surface)",
          border: "1px solid var(--color-border)",
        }}
      >
        <div className='flex items-center gap-3 mb-6'>
          <img
            src={miloMark}
            alt=''
            width={40}
            height={40}
            className='rounded-xl object-cover'
          />
          <div>
            <p
              className='font-bold text-foreground'
              style={{
                fontFamily: "var(--font-display)",
                fontSize: "var(--text-lg)",
              }}
            >
              Milo
            </p>
            <p className='text-sm text-muted'>
              {mode === "login" ? "Welcome back" : "Create your account"}
            </p>
          </div>
        </div>

        <button
          type='button'
          className='w-full rounded-xl px-4 py-3 text-sm font-semibold border disabled:opacity-60'
          style={{
            borderColor: "var(--color-border)",
            color: "var(--color-foreground)",
          }}
          onClick={continueWithGoogle}
          disabled={submitting || googlePending}
        >
          {googlePending ? "Continuing…" : "Continue with Google"}
        </button>

        <div className='flex items-center gap-3 my-5 text-xs text-subtle'>
          <span
            className='flex-1'
            style={{ height: "1px", background: "var(--color-border)" }}
          />
          or
          <span
            className='flex-1'
            style={{ height: "1px", background: "var(--color-border)" }}
          />
        </div>

        <form
          className='flex flex-col gap-3.5'
          noValidate
          onSubmit={(event) => void onSubmit(event)}
        >
          <label className='text-xs font-medium text-muted'>
            Email
            <input
              type='email'
              name='email'
              autoComplete='email'
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className='field w-full rounded-xl px-4 py-3 text-sm mt-1.5'
              required
            />
          </label>
          <label className='text-xs font-medium text-muted'>
            Password
            <span className='relative block mt-1.5'>
              <input
                type={showPassword ? "text" : "password"}
                name='password'
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className='field w-full rounded-xl px-4 py-3 text-sm pr-16'
                required
              />
              <button
                type='button'
                className='absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted'
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </span>
          </label>
          {mode === "signup" && (
            <label className='text-xs font-medium text-muted'>
              Confirm password
              <input
                type={showPassword ? "text" : "password"}
                name='confirmPassword'
                autoComplete='new-password'
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className='field w-full rounded-xl px-4 py-3 text-sm mt-1.5'
                required
              />
            </label>
          )}
          {error && (
            <p
              role='alert'
              className='text-sm'
              style={{ color: "var(--color-danger)" }}
            >
              {error}
            </p>
          )}
          <button
            type='submit'
            className='btn-primary rounded-xl py-3 text-sm font-semibold disabled:opacity-60'
            disabled={submitting || googlePending}
          >
            {submitting
              ? "Please wait…"
              : mode === "login"
                ? "Continue"
                : "Create account"}
          </button>
        </form>

        <p className='text-sm text-muted mt-5'>
          {mode === "login"
            ? "Don't have an account?"
            : "Already have an account?"}{" "}
          <button
            type='button'
            className='font-semibold'
            style={{ color: "var(--color-accent)" }}
            onClick={() => switchMode(mode === "login" ? "signup" : "login")}
          >
            {mode === "login" ? "Sign up" : "Log in"}
          </button>
        </p>
      </div>
    </main>
  )
}

function authErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError))
    return "Something went wrong. Please try again."
  if (error.message === "Couldn’t reach the server.")
    return "Couldn’t reach Milo. Check your connection and try again."
  if (error.status === 401) return error.message || "Invalid email or password."
  if (error.status === 409)
    return error.message || "An account with this email already exists."
  if (error.status === 400)
    return error.message || "Check the email and password and try again."
  return "Something went wrong. Please try again."
}
