import { useEffect, useRef, useState, type FC, type PointerEvent as ReactPointerEvent, type ReactNode } from "react"
import { motionAllowed, project, rubberband, spring } from "../../lib/spring"

export type SwipeAction = {
  label: string
  tone: "danger" | "neutral"
  onAction: () => void
}

const ACTION_WIDTH = 84
const SLOP = 10

/**
 * Swipe the row left (touch or pen) to show its actions behind it, as in Mail.
 * The row follows the finger 1:1, keeps the flick's speed when let go and
 * rests open or closed, whichever the flick was heading for. Every action is
 * also reachable without the gesture (the row's own Undo button, its details
 * sheet), so the hidden buttons stay out of the tab order while closed.
 */
export const SwipeRow: FC<{ actions: SwipeAction[]; children: ReactNode }> = ({ actions, children }) => {
  const row = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const offset = useRef(0)
  const stop = useRef<(() => void) | null>(null)
  const drag = useRef<{
    id: number
    x: number
    y: number
    from: number
    axis: "x" | "y" | null
    history: { x: number; t: number }[]
  } | null>(null)
  const [open, setOpen] = useState(false)
  const [moving, setMoving] = useState(false)
  const width = ACTION_WIDTH * actions.length

  function paint(value: number) {
    offset.current = value
    if (content.current) content.current.style.transform = value ? `translateX(${value}px)` : ""
    setMoving(value !== 0)
  }

  function settle(to: number, velocity = 0) {
    stop.current?.()
    setOpen(to !== 0)
    if (!motionAllowed()) {
      paint(to)
      return
    }
    stop.current = spring({
      from: offset.current,
      to,
      velocity,
      response: 0.3,
      // A flick carries momentum: let it overshoot a little.
      damping: Math.abs(velocity) > 300 ? 0.85 : 1,
      onUpdate: paint,
    })
  }

  // Close when the user touches anything else.
  useEffect(() => {
    if (!open) return
    function away(event: PointerEvent) {
      if (!row.current?.contains(event.target as Node)) settle(0)
    }
    document.addEventListener("pointerdown", away)
    return () => document.removeEventListener("pointerdown", away)
  })

  useEffect(() => () => stop.current?.(), [])

  function onPointerDown(event: ReactPointerEvent) {
    if (event.pointerType === "mouse" || actions.length === 0) return
    stop.current?.()
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, from: offset.current, axis: null, history: [] }
  }

  function onPointerMove(event: ReactPointerEvent) {
    const state = drag.current
    if (!state || state.id !== event.pointerId) return
    const dx = event.clientX - state.x
    const dy = event.clientY - state.y
    if (state.axis === null) {
      if (Math.hypot(dx, dy) < SLOP) return
      // Mostly vertical: the chat is scrolling, not this row.
      state.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y"
      if (state.axis === "y") {
        drag.current = null
        return
      }
      content.current?.setPointerCapture?.(event.pointerId)
    }
    let next = state.from + dx
    if (next > 0) next = rubberband(next, width)
    else if (next < -width) next = -width + rubberband(next + width, width)
    state.history.push({ x: event.clientX, t: event.timeStamp })
    if (state.history.length > 5) state.history.shift()
    paint(next)
  }

  function onPointerEnd(event: ReactPointerEvent) {
    const state = drag.current
    drag.current = null
    if (!state || state.axis !== "x") return
    const first = state.history[0]
    const last = state.history[state.history.length - 1]
    const elapsed = first && last ? last.t - first.t : 0
    const velocity = first && last && elapsed > 0 ? ((last.x - first.x) / elapsed) * 1000 : 0
    const resting = offset.current + project(velocity, 0.99)
    settle(resting < -width / 2 ? -width : 0, velocity)
    // The finger lifted on the row: don't let it count as a tap that opens it.
    if (Math.abs(event.clientX - state.x) > SLOP) {
      const swallow = (click: MouseEvent) => {
        click.stopPropagation()
        click.preventDefault()
      }
      window.addEventListener("click", swallow, { capture: true, once: true })
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0)
    }
  }

  return (
    <div ref={row} className="swipe-row relative" data-moving={moving || undefined}>
      <div className="swipe-actions absolute inset-y-0 right-0 flex" style={{ width }} aria-hidden={!open}>
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            tabIndex={open ? 0 : -1}
            className={`swipe-action swipe-action-${action.tone} font-semibold`}
            style={{ width: ACTION_WIDTH, fontSize: "var(--text-ui)" }}
            onClick={() => {
              settle(0)
              action.onAction()
            }}
          >
            {action.label}
          </button>
        ))}
      </div>
      <div
        ref={content}
        className="swipe-content relative"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        {children}
      </div>
    </div>
  )
}
