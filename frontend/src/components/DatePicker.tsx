import { lazy, Suspense, type FC } from "react"
import { longLabel } from "../lib/calendar"

export type DatePickerProps = {
  id?: string
  /** "YYYY-MM-DD", or "" for no date. */
  value: string
  onChange: (value: string) => void
  /** Earliest and latest days that can be picked, "YYYY-MM-DD". */
  min?: string
  max?: string
  /** Shown when there's no date. */
  placeholder?: string
  /** Offers Clear (an optional date). */
  clearable?: boolean
  /** "field": a boxed form field. "row": a value on the right of a sheet row. */
  variant?: "field" | "row"
  "aria-label"?: string
}

// Base UI's popover comes with the dropdown's chunk, loaded when the page is idle.
const load = () => import("./BaseDatePicker")
const BaseDatePicker = lazy(load)
if (typeof window !== "undefined") {
  const warm = () => void load()
  if ("requestIdleCallback" in window) window.requestIdleCallback(warm, { timeout: 4000 })
  else setTimeout(warm, 1500)
}

/** Milo's date picker. See BaseDatePicker for how it works. */
export const DatePicker: FC<DatePickerProps> = (props) => (
  <Suspense fallback={<ClosedDatePicker {...props} />}>
    <BaseDatePicker {...props} />
  </Suspense>
)

/** The closed field, for the moment before the calendar's code arrives. */
const ClosedDatePicker: FC<DatePickerProps> = ({ id, value, placeholder = "Choose a date", variant = "field", ...rest }) => (
  <button
    type="button"
    id={id}
    aria-label={rest["aria-label"]}
    disabled
    data-empty={value ? undefined : ""}
    className={variant === "row" ? "date-trigger date-trigger-row" : "field date-trigger w-full rounded-xl px-3 py-2"}
  >
    <span className="date-value">{value ? longLabel(value) : placeholder}</span>
  </button>
)
