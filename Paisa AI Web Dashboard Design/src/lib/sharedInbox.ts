/**
 * What another app shared to Milo (a UPI screenshot, a bank SMS), as the
 * service worker (assets/favicon/sw.js) left it. Taken once: reading it
 * empties the inbox, so a reload doesn't attach it again.
 */

const INBOX = "milo-share-inbox"
/** A share older than this was abandoned (the app was closed before sign-in): drop it. */
const FRESH_MS = 30 * 60 * 1000

export type Shared = { text: string | null; photo: File | null }

export function registerShareTarget(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // Without it Milo works the same; only sharing into it is off.
    })
  })
}

let taking: Promise<Shared | null> | null = null

/** One read per page load, however many times the chat mounts (React mounts twice in development). */
export function takeShared(): Promise<Shared | null> {
  taking ??= read()
  return taking
}

/** The chat put the share in the box: coming back to the chat later mustn't put it there again. */
export function forgetShared(): void {
  taking = Promise.resolve(null)
}

async function read(): Promise<Shared | null> {
  if (typeof caches === "undefined") return null
  try {
    if (!(await caches.has(INBOX))) return null
    const inbox = await caches.open(INBOX)
    const [textResponse, photoResponse] = await Promise.all([inbox.match("/shared/text"), inbox.match("/shared/photo")])
    await Promise.all([inbox.delete("/shared/text"), inbox.delete("/shared/photo")])

    const fresh = (response: Response | undefined) =>
      response !== undefined && Date.now() - Number(response.headers.get("x-shared-at") ?? 0) < FRESH_MS
    const text = fresh(textResponse) ? (await textResponse!.text()).trim().slice(0, 2000) || null : null
    let photo: File | null = null
    if (fresh(photoResponse)) {
      const blob = await photoResponse!.blob()
      const name = decodeURIComponent(photoResponse!.headers.get("x-name") ?? "shared.jpg")
      photo = new File([blob], name, { type: blob.type || "image/jpeg" })
    }
    return text || photo ? { text, photo } : null
  } catch {
    return null
  }
}

/** Tidies the address bar after a share opened the app (/?shared=1 → /). */
export function clearShareMarker(): void {
  const url = new URL(window.location.href)
  if (!url.searchParams.has("shared")) return
  url.searchParams.delete("shared")
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash)
}
