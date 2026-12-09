import { createContext } from "react"
import type { AuthUser } from "../types/auth"

export type AuthContextValue = {
  user: AuthUser | null
  isLoading: boolean
  isAuthenticated: boolean
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  /** Saves the display name shown on the account button; blank clears it. */
  setName: (name: string) => Promise<void>
  startGoogleLogin: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
