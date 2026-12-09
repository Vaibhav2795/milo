/*
 * Milo's service worker. One job: receive what's shared to Milo from another
 * app (Android's share sheet, once Milo is installed). The share arrives as a
 * POST to /share; it's kept in a cache for the page to pick up, then the app
 * opens. Nothing else is intercepted or cached: the app always loads fresh.
 */

const INBOX = "milo-share-inbox"

self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()))

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== "POST" || url.origin !== self.location.origin || url.pathname !== "/share") return
  event.respondWith(receive(event.request))
})

async function receive(request) {
  try {
    const form = await request.formData()
    const text = ["text", "title", "url"]
      .map((name) => form.get(name))
      .find((value) => typeof value === "string" && value.trim())
    const photo = form.getAll("photo").find((value) => value instanceof File && value.size > 0)

    const inbox = await caches.open(INBOX)
    await Promise.all([inbox.delete("/shared/text"), inbox.delete("/shared/photo")])
    const at = String(Date.now())
    if (text) await inbox.put("/shared/text", new Response(text, { headers: { "x-shared-at": at } }))
    if (photo) {
      await inbox.put(
        "/shared/photo",
        new Response(photo, { headers: { "content-type": photo.type || "image/jpeg", "x-shared-at": at, "x-name": encodeURIComponent(photo.name || "shared.jpg") } }),
      )
    }
  } catch {
    // An unreadable share still opens Milo.
  }
  return Response.redirect("/?shared=1", 303)
}
