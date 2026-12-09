import {
  type FC,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react"
import {
  isCompactViewport,
  motionAllowed,
  project,
  rubberband,
  spring,
} from "../lib/spring"

type Props = {
  onClose: () => void
  /** id of the heading that names the dialog. */
  labelledBy?: string
  /** Accessible name when there is no visible heading. */
  label?: string
  width?: "sm" | "md"
  /** When false, Escape, the backdrop and swipe-down are ignored (e.g. while saving). */
  dismissible?: boolean
  children: ReactNode
}

const DRAG_THRESHOLD = 8

/**
 * Native <dialog> shown modally: focus is trapped, the page behind is inert,
 * and Escape closes it. Centred card on wider screens; a bottom sheet you can
 * swipe down on phones. Exits animate from wherever the panel is, even when the
 * parent unmounts it.
 */
const Modal: FC<Props> = ({
  onClose,
  labelledBy,
  label,
  width = "md",
  dismissible = true,
  children,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const scrimRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  const dismissibleRef = useRef(dismissible)
  const exitVelocity = useRef(0)
  const stopAnimation = useRef<(() => void) | null>(null)
  const drag = useRef<{
    pointerId: number
    startX: number
    startY: number
    active: boolean
    offset: number
    history: { y: number; t: number }[]
  } | null>(null)

  onCloseRef.current = onClose
  dismissibleRef.current = dismissible

  // Open modally, animate in, and restore focus / animate out on unmount.
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    const panel = panelRef.current
    const scrim = scrimRef.current
    if (!dialog || !panel || !scrim) return
    const returnFocus = document.activeElement as HTMLElement | null
    const compact = isCompactViewport()
    const animate = motionAllowed()

    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal()
      // On touch screens, start focus on the sheet itself: no keyboard popping up
      // mid-slide, and no scroll jump to a field that's still off-screen.
      if (compact || window.matchMedia?.("(pointer: coarse)").matches) panel.focus({ preventScroll: true })
    } else {
      // No showModal (older engines, jsdom): open it and move focus inside, as showModal would.
      dialog.setAttribute("open", "")
      dialog
        .querySelector<HTMLElement>("[autofocus], button, input, select, textarea, a[href]")
        ?.focus()
    }

    let resizeWatch: ResizeObserver | null = null
    if (animate) {
      scrim.style.opacity = "0"
      if (compact) {
        // Where the sheet is, and how fast it's moving, so a change of height
        // can carry on from exactly there.
        let y = panel.offsetHeight
        let speed = 0
        let at = performance.now()
        const slideHome = (from: number, velocity: number) => {
          stopAnimation.current?.()
          stopAnimation.current = spring({
            from,
            to: 0,
            velocity,
            response: 0.4,
            damping: 1,
            onUpdate: (value) => {
              const now = performance.now()
              if (now > at) speed = ((value - y) / (now - at)) * 1000
              at = now
              y = value
              panel.style.transform = value === 0 ? "" : `translateY(${value}px)`
              scrim.style.opacity = String(Math.max(0, Math.min(1, 1 - value / Math.max(panel.offsetHeight, 1))))
            },
            onComplete: () => {
              speed = 0
            },
          })
        }
        slideHome(y, 0)

        // Content arriving (a transaction loading) changes the sheet's height. It's
        // pinned to the bottom, so its top would jump: shift by the change and keep going.
        let height = panel.offsetHeight
        if (typeof ResizeObserver === "function") {
          resizeWatch = new ResizeObserver(() => {
            const next = panel.offsetHeight
            const change = next - height
            height = next
            if (change === 0 || drag.current?.active) return
            slideHome(y + change, speed)
          })
          resizeWatch.observe(panel)
        }
      } else {
        stopAnimation.current = spring({
          from: 0,
          to: 1,
          response: 0.3,
          damping: 1,
          onUpdate: (p) => {
            panel.style.opacity = String(p)
            panel.style.transform = `scale(${0.96 + 0.04 * p})`
            scrim.style.opacity = String(p)
          },
        })
      }
    }

    return () => {
      resizeWatch?.disconnect()
      stopAnimation.current?.()
      // Snapshot now, while the panel is still at its on-screen position.
      const snapshot = animate ? (dialog.cloneNode(true) as HTMLDialogElement) : null
      // cloneNode copies attributes, not live values: carry over what the fields show.
      if (snapshot) {
        const live = dialog.querySelectorAll("select, input, textarea")
        snapshot.querySelectorAll("select, input, textarea").forEach((field, index) => {
          const source = live[index] as HTMLInputElement | undefined
          if (source) (field as HTMLInputElement).value = source.value
        })
      }
      const velocity = exitVelocity.current
      const finish = () => {
        // StrictMode re-runs effects without removing the node: only a real close exits.
        if (dialog.isConnected) return
        if (snapshot) ghostExit(snapshot, compact, velocity)
        if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true })
      }
      queueMicrotask(finish)
    }
  }, [])

  // Escape fires "cancel" on a modal dialog.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    function onCancel(event: Event) {
      event.preventDefault()
      if (dismissibleRef.current) onCloseRef.current()
    }
    function onKeyDown(event: KeyboardEvent) {
      // Fallback where the browser lacks showModal (and so never fires cancel).
      if (event.key === "Escape" && typeof dialog?.showModal !== "function") {
        if (dismissibleRef.current) onCloseRef.current()
      }
    }
    dialog.addEventListener("cancel", onCancel)
    dialog.addEventListener("keydown", onKeyDown)
    return () => {
      dialog.removeEventListener("cancel", onCancel)
      dialog.removeEventListener("keydown", onKeyDown)
    }
  }, [])

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const panel = panelRef.current
    if (!panel || !isCompactViewport() || event.button !== 0) return
    // Drag from the grab handle or the header row, like a native sheet.
    const target = event.target as Element | null
    if (!target?.closest(".modal-handle, .modal-handle + *")) return
    // Chips and other tappable rows in the header keep their own touches.
    if (target.closest("[data-no-sheet-drag]")) return
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      offset: 0,
      history: [{ y: event.clientY, t: event.timeStamp }],
    }
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const state = drag.current
    const panel = panelRef.current
    const scrim = scrimRef.current
    if (!state || !panel || !scrim || event.pointerId !== state.pointerId) return
    const dy = event.clientY - state.startY
    if (!state.active) {
      if (Math.abs(dy) < DRAG_THRESHOLD) {
        // Moving sideways first: that's not a pull on the sheet. Let it go.
        if (Math.abs(event.clientX - state.startX) >= DRAG_THRESHOLD) drag.current = null
        return
      }
      // Only a mostly-vertical pull moves the sheet.
      if (Math.abs(event.clientX - state.startX) > Math.abs(dy)) {
        drag.current = null
        return
      }
      state.active = true
      stopAnimation.current?.()
      panel.setPointerCapture(event.pointerId)
    }
    const height = panel.offsetHeight
    state.offset = dy >= 0 ? dy : rubberband(dy, height)
    state.history.push({ y: event.clientY, t: event.timeStamp })
    if (state.history.length > 6) state.history.shift()
    panel.style.transform = `translateY(${state.offset}px)`
    scrim.style.opacity = String(Math.max(0, 1 - Math.max(state.offset, 0) / height))
  }

  function onPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    const state = drag.current
    const panel = panelRef.current
    const scrim = scrimRef.current
    drag.current = null
    if (!state?.active || !panel || !scrim) return
    if (panel.hasPointerCapture(event.pointerId)) panel.releasePointerCapture(event.pointerId)

    const first = state.history[0]
    const last = state.history[state.history.length - 1]
    const dt = first && last ? (last.t - first.t) / 1000 : 0
    const velocity = first && last && dt > 0 ? (last.y - first.y) / dt : 0
    const height = panel.offsetHeight
    const restingPoint = state.offset + project(velocity)

    if (dismissibleRef.current && restingPoint > height / 2) {
      exitVelocity.current = velocity
      onCloseRef.current()
      return
    }

    // Not far enough: spring home, carrying the finger's velocity.
    stopAnimation.current = spring({
      from: state.offset,
      to: 0,
      velocity,
      response: 0.3,
      damping: 0.85,
      onUpdate: (y) => {
        panel.style.transform = `translateY(${y}px)`
        scrim.style.opacity = String(Math.max(0, Math.min(1, 1 - y / height)))
      },
    })
  }

  return (
    <dialog
      ref={dialogRef}
      className='modal'
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
    >
      <div
        ref={scrimRef}
        className='modal-scrim scrim'
        aria-hidden='true'
        onClick={() => {
          if (dismissibleRef.current) onCloseRef.current()
        }}
      />
      <div
        ref={panelRef}
        className={`modal-panel modal-panel-${width}`}
        tabIndex={-1}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <div className='modal-handle' aria-hidden='true' />
        {children}
      </div>
    </dialog>
  )
}

/**
 * Leaves an inert copy of the dialog in place and animates it away from its
 * current on-screen position, so closing never jumps, however it was triggered.
 */
function ghostExit(ghost: HTMLDialogElement, compact: boolean, velocity: number) {
  ghost.removeAttribute("id")
  ghost.setAttribute("open", "")
  ghost.setAttribute("aria-hidden", "true")
  ghost.inert = true
  ghost.classList.add("modal-ghost")
  document.body.appendChild(ghost)

  const panel = ghost.querySelector<HTMLElement>(".modal-panel")
  const scrim = ghost.querySelector<HTMLElement>(".modal-scrim")
  if (!panel || !scrim) {
    ghost.remove()
    return
  }
  const startOpacity = Number(scrim.style.opacity || "1")

  if (compact) {
    const height = panel.offsetHeight
    const from = parseTranslateY(panel.style.transform)
    spring({
      from,
      to: height,
      velocity: Math.max(velocity, 0),
      response: 0.3,
      damping: 1,
      onUpdate: (y) => {
        panel.style.transform = `translateY(${y}px)`
        scrim.style.opacity = String(startOpacity * Math.max(0, 1 - (y - from) / Math.max(height - from, 1)))
      },
      onComplete: () => ghost.remove(),
    })
  } else {
    spring({
      from: 1,
      to: 0,
      response: 0.25,
      damping: 1,
      onUpdate: (p) => {
        panel.style.opacity = String(p)
        panel.style.transform = `scale(${0.96 + 0.04 * p})`
        scrim.style.opacity = String(startOpacity * p)
      },
      onComplete: () => ghost.remove(),
    })
  }
}

function parseTranslateY(transform: string): number {
  const match = /translateY\((-?[\d.]+)px\)/.exec(transform)
  return match ? Number(match[1]) : 0
}

export default Modal
