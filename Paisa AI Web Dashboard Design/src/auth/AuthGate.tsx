import type { ReactNode } from "react"
import miloMark from "../../assets/images/milo.png"
import { useAuth } from "./useAuth"
import { AuthPage } from "./AuthPage"

export function AuthGate({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useAuth()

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

  if (!isAuthenticated) return <AuthPage />

  return children
}
