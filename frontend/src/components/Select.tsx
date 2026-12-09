import { lazy, Suspense, type FC } from "react"

export type SelectOption = { value: string; label: string }
export type SelectGroup = { label?: string; options: SelectOption[] }

export type SelectProps = {
  id?: string
  value: string
  onChange: (value: string) => void
  /** A flat list, or `groups` for labelled sections ("Money in", "Everything else"). */
  options?: SelectOption[]
  groups?: SelectGroup[]
  /** Shown when no option matches the value. */
  placeholder?: string
  disabled?: boolean
  "aria-label"?: string
}

// Base UI (keyboard, type-ahead, positioning) is ~40 KB: it isn't in the first
// download. It's fetched once the page is idle, well before a sheet opens.
const load = () => import("./BaseSelect")
const BaseSelect = lazy(load)
if (typeof window !== "undefined") {
  const warm = () => void load()
  if ("requestIdleCallback" in window) window.requestIdleCallback(warm, { timeout: 4000 })
  else setTimeout(warm, 1500)
}

/** Milo's dropdown. See BaseSelect for how it works. */
export const Select: FC<SelectProps> = (props) => (
  <Suspense fallback={<ClosedSelect {...props} />}>
    <BaseSelect {...props} />
  </Suspense>
)

/** What the field looks like closed, shown for the moment before Base UI arrives. */
const ClosedSelect: FC<SelectProps> = ({ id, value, options, groups, placeholder, ...rest }) => {
  const label = (groups ?? [{ options: options ?? [] }]).flatMap((group) => group.options).find((option) => option.value === value)?.label
  return (
    <button type="button" id={id} aria-label={rest["aria-label"]} disabled className="field select-trigger w-full rounded-xl px-3 py-2">
      <span className="select-value" data-placeholder={label ? undefined : ""}>
        {label ?? placeholder ?? ""}
      </span>
      <span className="select-icon" aria-hidden="true">
        <svg width="12" height="12" viewBox="0 0 12 12">
          <path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </button>
  )
}
