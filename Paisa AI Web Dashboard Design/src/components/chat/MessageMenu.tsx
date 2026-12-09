import { useCallback, useEffect, useRef, useState, type FC, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react"
import { haptic } from "../../lib/feedback"
import { useDismissOnOutside } from "../../lib/useDismissOnOutside"

export type MessageAction = { label: string; onSelect: () => void }

const HOLD_MS = 450
const SLOP = 10

/**
 * Hold a message (or right-click it) for a small menu: Copy, Send again. The
 * menu opens beside the message, from its edge, and closes on Escape, a tap
 * elsewhere, or after picking. Arrow keys move between its items.
 */
export const MessageMenu: FC<{ actions: MessageAction[]; align: "start" | "end"; className?: string; children: ReactNode }> = ({
  actions,
  align,
  className = "",
  children,
}) => {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null)
  const held = useRef(false)
  const close = useCallback(() => setOpen(false), [])
  useDismissOnOutside(open, box, close)

  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus()
  }, [open])

  useEffect(() => () => window.clearTimeout(hold.current?.timer), [])

  function onPointerDown(event: ReactPointerEvent) {
    if (event.pointerType === "mouse") return
    held.current = false
    const timer = window.setTimeout(() => {
      held.current = true
      hold.current = null
      haptic("save")
      setOpen(true)
    }, HOLD_MS)
    hold.current = { timer, x: event.clientX, y: event.clientY }
  }

  function onPointerMove(event: ReactPointerEvent) {
    const state = hold.current
    if (state && Math.hypot(event.clientX - state.x, event.clientY - state.y) > SLOP) cancelHold()
  }

  function cancelHold() {
    if (hold.current) window.clearTimeout(hold.current.timer)
    hold.current = null
  }

  function onKeyDown(event: ReactKeyboardEvent) {
    if (event.key === "Escape") {
      event.stopPropagation()
      setOpen(false)
      return
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
    event.preventDefault()
    const items = [...(menu.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])]
    const index = items.indexOf(document.activeElement as HTMLElement)
    const next = items[(index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]
    next?.focus()
  }

  return (
    <div
      ref={box}
      className={`message-menu relative min-w-0 ${className}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={cancelHold}
      onPointerCancel={cancelHold}
      onContextMenu={(event) => {
        // Right-click, or the long-press some phones report as one.
        event.preventDefault()
        cancelHold()
        setOpen(true)
      }}
      // The finger lifting after a hold isn't a tap.
      onClickCapture={(event) => {
        if (held.current) {
          event.stopPropagation()
          event.preventDefault()
          held.current = false
        }
      }}
    >
      {children}
      {open && (
        <div
          ref={menu}
          role="menu"
          aria-label="Message"
          onKeyDown={onKeyDown}
          className={`popover absolute top-full mt-1.5 min-w-[9rem] rounded-xl py-1.5 ${align === "end" ? "right-0" : "left-0"}`}
          style={{ transformOrigin: align === "end" ? "top right" : "top left" }}
        >
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              className="menu-item block w-full text-left px-3 py-2"
              onClick={() => {
                setOpen(false)
                action.onSelect()
              }}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Copies text, falling back to a hidden textarea where the clipboard API is missing. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const area = document.createElement("textarea")
      area.value = text
      area.setAttribute("readonly", "")
      area.style.position = "fixed"
      area.style.opacity = "0"
      document.body.append(area)
      area.select()
      const done = document.execCommand("copy")
      area.remove()
      return done
    } catch {
      return false
    }
  }
}
