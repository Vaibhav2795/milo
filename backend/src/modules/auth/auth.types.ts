export interface AuthenticatedUser {
  id: string
  email: string
  /** First and last name when known (Google, Telegram, or set in Settings). */
  name?: string | null
}

export interface AuthResult {
  user: AuthenticatedUser
}
