import { API_BASE_URL, apiGet, apiSend } from "../lib/apiClient"
import type { AuthUser } from "../types/auth"

type AuthResponse = { user: AuthUser }

export function getCurrentUser(): Promise<AuthResponse> {
  return apiGet<AuthResponse>("/api/auth/me")
}

export function login(email: string, password: string): Promise<AuthResponse> {
  return apiSend<AuthResponse>("/api/auth/login", "POST", { email, password }) as Promise<AuthResponse>
}

export function register(email: string, password: string): Promise<AuthResponse> {
  return apiSend<AuthResponse>("/api/auth/register", "POST", { email, password }) as Promise<AuthResponse>
}

export function logout(): Promise<{ success: boolean } | null> {
  return apiSend<{ success: boolean }>("/api/auth/logout", "POST")
}

export function updateName(name: string): Promise<AuthResponse> {
  return apiSend<AuthResponse>("/api/auth/me", "PATCH", { name }) as Promise<AuthResponse>
}

export function startGoogleLogin(): void {
  window.location.assign(`${API_BASE_URL}/api/auth/google`)
}

export type AuthProviders = { google: boolean }

/** Which sign-in options the server offers. */
export function getAuthProviders(): Promise<AuthProviders> {
  return apiGet<AuthProviders>("/api/auth/providers")
}
