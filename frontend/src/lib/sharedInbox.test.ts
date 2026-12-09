import { afterEach, describe, expect, it, vi } from "vitest"

/** A stand-in for the Cache Storage the service worker writes to. */
function fakeCaches(entries: Record<string, Response>) {
  const store = new Map(Object.entries(entries))
  const inbox = {
    match: vi.fn(async (key: string) => store.get(key)?.clone()),
    delete: vi.fn(async (key: string) => store.delete(key)),
  }
  vi.stubGlobal("caches", { has: vi.fn(async () => true), open: vi.fn(async () => inbox) })
  return store
}

const at = (ms = Date.now()) => ({ "x-shared-at": String(ms) })

describe("shared inbox", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it("hands over a shared photo and its text once, then empties the inbox", async () => {
    const store = fakeCaches({
      "/shared/text": new Response("Paid ₹450 to Swiggy", { headers: at() }),
      "/shared/photo": new Response("img", { headers: { ...at(), "content-type": "image/png", "x-name": "gpay.png" } }),
    })
    const { forgetShared, takeShared } = await import("./sharedInbox")
    const shared = await takeShared()
    expect(shared?.text).toBe("Paid ₹450 to Swiggy")
    expect(shared?.photo?.name).toBe("gpay.png")
    expect(shared?.photo?.type).toBe("image/png")
    expect(store.size).toBe(0)
    // A second mount in the same load gets the same share; after it's used, nothing.
    expect(await takeShared()).toBe(shared)
    forgetShared()
    expect(await takeShared()).toBeNull()
  })

  it("drops a share left from long ago", async () => {
    fakeCaches({ "/shared/text": new Response("old", { headers: at(Date.now() - 60 * 60 * 1000) }) })
    const { takeShared } = await import("./sharedInbox")
    expect(await takeShared()).toBeNull()
  })
})
