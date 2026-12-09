import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import {
  getCurrentUser,
  login as loginRequest,
  logout as logoutRequest,
  register as registerRequest,
  startGoogleLogin,
  updateName,
} from "../api/auth"
import { ApiError } from "../lib/apiClient"
import type { AuthUser } from "../types/auth"
import { AuthContext, type AuthContextValue } from "./auth-context"

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const refreshUser = useCallback(async () => {
    try {
      const response = await getCurrentUser()
      setUser(response.user)
    } catch (error) {
      setUser(null)
      if (!(error instanceof ApiError) || error.status !== 401) {
        return
      }
    }
  }, [])

  useEffect(() => {
    let active = true

    getCurrentUser()
      .then((response) => {
        if (active) setUser(response.user)
      })
      .catch(() => {
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const response = await loginRequest(email, password)
    setUser(response.user)
    // The sign-in answer carries no name; the account does.
    getCurrentUser()
      .then((me) => setUser((current) => (current?.id === me.user.id ? me.user : current)))
      .catch(() => {})
  }, [])

  const setName = useCallback(async (name: string) => {
    const response = await updateName(name)
    setUser(response.user)
  }, [])

  const register = useCallback(async (email: string, password: string) => {
    const response = await registerRequest(email, password)
    setUser(response.user)
  }, [])

  const logout = useCallback(async () => {
    await logoutRequest()
    setUser(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: user !== null,
      login,
      register,
      logout,
      refreshUser,
      setName,
      startGoogleLogin,
    }),
    [user, isLoading, login, register, logout, refreshUser, setName],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
