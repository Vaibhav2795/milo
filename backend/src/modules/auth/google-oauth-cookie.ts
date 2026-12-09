export const GOOGLE_OAUTH_STATE_COOKIE = "milo_google_oauth_state"

const TEN_MINUTES_SECONDS = 10 * 60

export function googleOAuthStateCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure,
    maxAge: TEN_MINUTES_SECONDS,
  }
}
