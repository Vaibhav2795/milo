export const SESSION_COOKIE_NAME = "milo_session"

const DAY_SECONDS = 24 * 60 * 60

export function sessionCookieOptions(input: { ttlDays: number; secure: boolean }) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: input.secure,
    maxAge: input.ttlDays * DAY_SECONDS,
  }
}
