/**
 * Keeps the app inside what's visible on a phone. Android resizes the page for
 * the keyboard (interactive-widget=resizes-content in index.html); iOS Safari
 * doesn't: it lays the keyboard over the page and scrolls the page up, so the
 * top bar slides away and the box jumps. Here the app follows the visual
 * viewport instead: its height is what the keyboard leaves, its top is where
 * the visible area starts, and the page itself never scrolls.
 */
export function followVisualViewport(): () => void {
  const viewport = typeof window === "undefined" ? undefined : window.visualViewport
  if (!viewport) return () => {}
  const root = document.documentElement
  let frame = 0
  // The tallest the visible area has been, per orientation: the keyboard-free height.
  let tallest = 0
  let portrait = window.innerHeight >= window.innerWidth

  const update = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      root.style.setProperty("--app-height", `${Math.round(viewport.height)}px`)
      root.style.setProperty("--app-top", `${Math.round(viewport.offsetTop)}px`)
      const nowPortrait = window.innerHeight >= window.innerWidth
      if (nowPortrait !== portrait) {
        portrait = nowPortrait
        tallest = 0
      }
      tallest = Math.max(tallest, viewport.height, window.innerHeight)
      // A keyboard takes more than a quarter of the screen; a browser bar collapsing doesn't.
      // Measured against the tallest height seen, because newer iOS shrinks the page
      // itself for the keyboard (like Android), so innerHeight shrinks along with it.
      root.toggleAttribute("data-keyboard", tallest - viewport.height > tallest * 0.25)
    })
  }

  update()
  viewport.addEventListener("resize", update)
  viewport.addEventListener("scroll", update)
  return () => {
    cancelAnimationFrame(frame)
    viewport.removeEventListener("resize", update)
    viewport.removeEventListener("scroll", update)
  }
}
