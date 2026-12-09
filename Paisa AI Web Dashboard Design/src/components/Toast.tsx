import {
  createContext,
  type FC,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"

/**
 * Completion feedback: a short message after something saves or deletes.
 * One at a time, announced politely to screen readers, gone after a few
 * seconds. Sits above the mobile tab bar.
 */

type ToastAction = { label: string; onAction: () => void }
type ToastInput = { message: string; action?: ToastAction }
type ToastState = ToastInput & { id: number; leaving: boolean }

type ToastApi = { show: (message: string, action?: ToastAction) => void }

const VISIBLE_MS = 3200
const LEAVE_MS = 180

const ToastContext = createContext<ToastApi>({ show: () => undefined })

export function useToast(): ToastApi {
  return useContext(ToastContext)
}

export const ToastProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const [toast, setToast] = useState<ToastState | null>(null)
  const nextId = useRef(0)
  const timers = useRef<number[]>([])

  const clearTimers = () => {
    timers.current.forEach((timer) => window.clearTimeout(timer))
    timers.current = []
  }

  const dismiss = useCallback((id: number) => {
    setToast((current) => (current?.id === id ? { ...current, leaving: true } : current))
    timers.current.push(
      window.setTimeout(() => {
        setToast((current) => (current?.id === id ? null : current))
      }, LEAVE_MS),
    )
  }, [])

  const show = useCallback(
    (message: string, action?: ToastAction) => {
      clearTimers()
      nextId.current += 1
      const id = nextId.current
      setToast({ id, message, action, leaving: false })
      timers.current.push(window.setTimeout(() => dismiss(id), VISIBLE_MS))
    },
    [dismiss],
  )

  useEffect(() => clearTimers, [])

  const api = useMemo(() => ({ show }), [show])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className='toast-region' role='status' aria-live='polite'>
        {toast && (
          <div key={toast.id} className={`toast ${toast.leaving ? "toast-leaving" : ""}`}>
            <span>{toast.message}</span>
            {toast.action && (
              <button
                type='button'
                className='toast-action'
                onClick={() => {
                  toast.action?.onAction()
                  dismiss(toast.id)
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}
