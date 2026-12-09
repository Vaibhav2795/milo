import { useRef, type ReactNode } from "react"
import { Navigate, useLocation } from "react-router-dom"
import miloMark from "../../assets/images/milo.png"
import { useAuth } from "./useAuth"
import { HomePage } from "../home/HomePage"
import { pagePath, safeNextPath } from "../lib/routes"

type GateState = { next?: string } | null

/**
 * Signed out: the homepage at /. A link into the app (/settings from Telegram)
 * lands there with the login form open, and returns to the link after login.
 * Signed in: / leads to the chat (or back to that link).
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useAuth()
  const location = useLocation()
  // Signed in at some point during this visit: signing out shouldn't pop the login form.
  const wasSignedIn = useRef(false)

  if (isLoading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ background: "var(--color-background)" }}
        role="status"
        aria-live="polite"
        aria-label="Loading Milo"
      >
        <img src={miloMark} alt="" width={48} height={48} className="rounded-xl object-cover" />
      </div>
    )
  }

  const next = safeNextPath((location.state as GateState)?.next)

  if (!isAuthenticated) {
    if (location.pathname !== pagePath.home) {
      const state = wasSignedIn.current ? null : { next: location.pathname + location.search }
      return <Navigate to={pagePath.home} replace state={state} />
    }
    return <HomePage initialAuth={next ? "login" : null} />
  }

  wasSignedIn.current = true
  if (location.pathname === pagePath.home) return <Navigate to={next ?? pagePath.chat} replace />

  return children
}
