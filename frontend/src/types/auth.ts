export type AuthUser = {
  id: string
  email: string
  /** First and last name when known: from Google, Telegram, or typed in Settings. */
  name?: string | null
}

export type AuthStatus = "loading" | "authenticated" | "unauthenticated"
