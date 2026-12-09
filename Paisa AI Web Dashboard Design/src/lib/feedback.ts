/**
 * Small feel-good touches that need memory or the device: a light tap on
 * Android when something saves or is undone, and whether the composer's hint
 * has done its job yet.
 */

const SAVES_KEY = "milo.savesSeen"
/** After this many saves the user knows Milo saves straight away. */
export const HINT_SAVES = 3

export function savesSeen(): number {
  try {
    return Number(localStorage.getItem(SAVES_KEY)) || 0
  } catch {
    return 0
  }
}

export function noteSave(): void {
  try {
    localStorage.setItem(SAVES_KEY, String(savesSeen() + 1))
  } catch {
    // Private mode: the hint just stays.
  }
}

/** A short tick for a save, a double one for an undo. Phones without vibration ignore it. */
export function haptic(kind: "save" | "undo"): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(kind === "save" ? 10 : [8, 50, 8])
    }
  } catch {
    // Some browsers refuse without a recent tap; feedback is optional.
  }
}
