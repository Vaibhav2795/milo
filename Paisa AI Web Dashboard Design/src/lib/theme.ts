import { useSyncExternalStore } from "react"

/** What the person picked. "system" follows the phone or computer setting. */
export type ThemeChoice = "system" | "light" | "dark"
export type Theme = "light" | "dark"

/* Kept in step with the inline script in index.html, which runs before first paint. */
export const THEME_KEY = "milo-theme"
const BAR_COLOR: Record<Theme, string> = { light: "#f7f7f8", dark: "#111214" }

const listeners = new Set<() => void>()

function systemTheme(): Theme {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "light"
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

export function readChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    return saved === "light" || saved === "dark" ? saved : "system"
  } catch {
    return "system"
  }
}

export function resolveTheme(choice: ThemeChoice): Theme {
  return choice === "system" ? systemTheme() : choice
}

/** Puts the theme on <html> and the browser bar; eases the change when asked. */
export function applyTheme(choice: ThemeChoice, ease = false): void {
  if (typeof document === "undefined") return
  const root = document.documentElement
  const theme = resolveTheme(choice)
  if (root.dataset.theme === theme) return
  if (ease) {
    root.setAttribute("data-theme-changing", "")
    window.setTimeout(() => root.removeAttribute("data-theme-changing"), 300)
  }
  root.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR_COLOR[theme])
}

export function setThemeChoice(choice: ThemeChoice): void {
  try {
    if (choice === "system") localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, choice)
  } catch {
    /* Private mode: the choice lasts this visit. */
  }
  current = choice
  applyTheme(choice, true)
  listeners.forEach((listener) => listener())
}

let current: ThemeChoice = readChoice()

/* While on "system", follow the setting as it changes (e.g. sunset on iOS). */
if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => {
    if (current === "system") applyTheme("system", true)
  })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useThemeChoice(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const choice = useSyncExternalStore(subscribe, () => current, () => "system" as ThemeChoice)
  return [choice, setThemeChoice]
}
