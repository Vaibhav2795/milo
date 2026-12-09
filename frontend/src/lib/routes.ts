/** The homepage is for visitors; signed in, Milo is one conversation, and Settings. */
export const pagePath = {
  /** The signed-out homepage. Signed in, it leads to the chat. */
  home: "/",
  chat: "/chat",
  settings: "/settings",
  /** Admins only: AI spend and plans. */
  admin: "/admin",
} as const

/** A same-site path to return to after signing in, or null if it isn't one. */
export function safeNextPath(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return null
  return value === pagePath.home ? null : value
}
