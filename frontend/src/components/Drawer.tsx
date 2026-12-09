import { type FC, type ReactNode, useEffect, useLayoutEffect, useRef } from "react"

type Props = {
  /** Shown while true. */
  open: boolean
  /** Escape or a tap on the dimmed page asked to close. */
  onRequestClose: () => void
  label: string
  children: ReactNode
}

/**
 * A panel on the right over a dimmed page. No animation: it's there, then it's
 * gone. Native <dialog>, so focus stays inside and the page behind is inert.
 */
export const Drawer: FC<Props> = ({ open, onRequestClose, label, children }) => {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const requestClose = useRef(onRequestClose)
  requestClose.current = onRequestClose

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!open || !dialog) return
    returnFocus.current = document.activeElement as HTMLElement | null
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal()
    } else dialog.setAttribute("open", "")
    return () => {
      if (returnFocus.current?.isConnected) returnFocus.current.focus({ preventScroll: true })
    }
  }, [open])

  // Escape fires "cancel" on a modal dialog.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!open || !dialog) return
    function onCancel(event: Event) {
      event.preventDefault()
      requestClose.current()
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && typeof dialog?.showModal !== "function") requestClose.current()
    }
    dialog.addEventListener("cancel", onCancel)
    dialog.addEventListener("keydown", onKeyDown)
    return () => {
      dialog.removeEventListener("cancel", onCancel)
      dialog.removeEventListener("keydown", onKeyDown)
    }
  }, [open])

  if (!open) return null

  return (
    <dialog ref={dialogRef} className="drawer" aria-label={label}>
      <div className="drawer-scrim" aria-hidden="true" onClick={() => requestClose.current()} />
      <div className="drawer-panel">{children}</div>
    </dialog>
  )
}
