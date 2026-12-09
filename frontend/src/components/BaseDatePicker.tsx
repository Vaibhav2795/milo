import { Popover } from "@base-ui/react/popover"
import { useRef, useState, type FC, type KeyboardEvent } from "react"
import {
  addDays,
  addMonths,
  longLabel,
  monthGrid,
  monthLabel,
  parseDay,
  spokenLabel,
  todayKey,
  within,
} from "../lib/calendar"
import type { DatePickerProps as Props } from "./DatePicker"

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"]

/**
 * Milo's date picker: the closed field shows the date in words; the calendar is
 * Milo's (the browser's can't be styled). Arrow keys move by day and week,
 * Page Up/Down by month, Enter picks. Inside a sheet (a native <dialog>) it
 * renders into that dialog, so it sits above it.
 */
const BaseDatePicker: FC<Props> = ({ id, value, onChange, min, max, placeholder = "Choose a date", clearable, variant = "field", ...rest }) => {
  const [open, setOpen] = useState(false)
  const [container, setContainer] = useState<HTMLElement | null>(null)
  const today = todayKey()
  const start = value || (within(today, min, max) ? today : (min ?? max ?? today))
  const [focused, setFocused] = useState(start)
  const grid = useRef<HTMLDivElement>(null)

  const shown = parseDay(focused)!
  const days = monthGrid(shown.year, shown.month)

  function pick(key: string) {
    if (!within(key, min, max)) return
    onChange(key)
    setOpen(false)
  }

  // Keep keyboard focus on the day being moved to, across months.
  function move(next: string) {
    if (!within(next, min, max)) return
    setFocused(next)
    requestAnimationFrame(() => grid.current?.querySelector<HTMLButtonElement>(`[data-key="${next}"]`)?.focus())
  }

  function onKeyDown(event: KeyboardEvent) {
    const steps: Record<string, () => string> = {
      ArrowLeft: () => addDays(focused, -1),
      ArrowRight: () => addDays(focused, 1),
      ArrowUp: () => addDays(focused, -7),
      ArrowDown: () => addDays(focused, 7),
      PageUp: () => addMonths(focused, -1),
      PageDown: () => addMonths(focused, 1),
      Home: () => addDays(focused, -(parseDay(focused)!.day - 1)),
    }
    const step = steps[event.key]
    if (!step) return
    event.preventDefault()
    move(step())
  }

  const label = value ? longLabel(value) : placeholder

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        if (next) setFocused(start)
        setOpen(next)
      }}
    >
      <Popover.Trigger
        id={id}
        aria-label={rest["aria-label"]}
        ref={(element: HTMLElement | null) => setContainer(element?.closest("dialog") ?? null)}
        className={variant === "row" ? "date-trigger date-trigger-row" : "field date-trigger w-full rounded-xl px-3 py-2"}
        data-empty={value ? undefined : ""}
      >
        <span className="date-value">{label}</span>
        <svg className="date-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <rect x="2.25" y="3.25" width="11.5" height="10.5" rx="2.25" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M2.5 6.75h11M5.5 1.75v3M10.5 1.75v3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Positioner className="date-positioner" sideOffset={6} align={variant === "row" ? "end" : "start"}>
          <Popover.Popup className="date-popup" initialFocus={() => grid.current?.querySelector<HTMLElement>(`[data-key="${focused}"]`) ?? true}>
            <div className="date-header">
              <p className="date-month" aria-live="polite">
                {monthLabel(shown.year, shown.month)}
              </p>
              <div className="date-nav">
                <button type="button" className="date-nav-button" aria-label="Previous month" onClick={() => setFocused(addMonths(focused, -1))}>
                  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M10 3.5L5.5 8l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <button type="button" className="date-nav-button" aria-label="Next month" onClick={() => setFocused(addMonths(focused, 1))}>
                  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M6 3.5L10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
            </div>
            <div className="date-weekdays" aria-hidden="true">
              {WEEKDAYS.map((day, index) => (
                <span key={index}>{day}</span>
              ))}
            </div>
            <div ref={grid} role="grid" aria-label={monthLabel(shown.year, shown.month)} className="date-grid" onKeyDown={onKeyDown}>
              {days.map(({ key, inMonth }) => {
                const allowed = within(key, min, max)
                return (
                  <button
                    key={key}
                    type="button"
                    role="gridcell"
                    data-key={key}
                    tabIndex={key === focused ? 0 : -1}
                    disabled={!allowed}
                    aria-selected={key === value}
                    aria-current={key === today ? "date" : undefined}
                    aria-label={spokenLabel(key)}
                    data-outside={inMonth ? undefined : ""}
                    onClick={() => pick(key)}
                    onFocus={() => setFocused(key)}
                    className="date-day"
                  >
                    {Number(key.slice(8))}
                  </button>
                )
              })}
            </div>
            <div className="date-footer">
              {clearable && value ? (
                <button
                  type="button"
                  className="date-link"
                  onClick={() => {
                    onChange("")
                    setOpen(false)
                  }}
                >
                  Clear
                </button>
              ) : (
                <span />
              )}
              <button type="button" className="date-link" disabled={!within(today, min, max)} onClick={() => pick(today)}>
                Today
              </button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

export default BaseDatePicker
