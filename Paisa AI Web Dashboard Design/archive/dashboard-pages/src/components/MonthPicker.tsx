import { type FC, useCallback, useRef, useState } from "react"
import { useDismissOnOutside } from "../lib/useDismissOnOutside"

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]

type Props = {
  monthIndex: number
  year: number
  onMonthChange: (monthIndex: number) => void
}

const MonthPicker: FC<Props> = ({ monthIndex, year, onMonthChange }) => {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismissOnOutside(open, ref, close)

  const now = new Date()
  const latestMonth = year === now.getFullYear() ? now.getMonth() : 11
  const selectedMonth = MONTHS[monthIndex] ?? MONTHS[0]

  return (
    <div className='relative' ref={ref}>
      <button
        type='button'
        aria-haspopup='listbox'
        aria-expanded={open}
        aria-label={`Month: ${selectedMonth} ${year}`}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false)
        }}
        className='flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold text-muted hover:border-primary transition-colors'
        style={{
          borderColor: "var(--color-border)",
          background: "var(--color-surface)",
        }}
      >
        <svg
          width='14'
          height='14'
          viewBox='0 0 24 24'
          fill='none'
          stroke='currentColor'
          strokeWidth='2'
          aria-hidden='true'
        >
          <rect x='3' y='4' width='18' height='18' rx='2' />
          <line x1='16' y1='2' x2='16' y2='6' />
          <line x1='8' y1='2' x2='8' y2='6' />
          <line x1='3' y1='10' x2='21' y2='10' />
        </svg>
        {selectedMonth} {year}
        <svg
          width='12'
          height='12'
          viewBox='0 0 24 24'
          fill='none'
          stroke='currentColor'
          strokeWidth='2.5'
          aria-hidden='true'
        >
          <polyline points='6,9 12,15 18,9' />
        </svg>
      </button>

      {open && (
        <div
          role='listbox'
          aria-label='Month'
          className='popover absolute right-0 top-full mt-2 rounded-2xl border z-50 py-2'
          style={{
            background: "var(--color-surface)",
            borderColor: "var(--color-border)",
            minWidth: "180px",
            boxShadow: "var(--shadow-overlay)",
            transformOrigin: "top right",
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false)
          }}
        >
          {MONTHS.map((month, index) => {
            const selected = index === monthIndex
            const disabled = index > latestMonth
            return (
              <button
                key={month}
                type='button'
                role='option'
                aria-selected={selected}
                disabled={disabled}
                onClick={() => {
                  onMonthChange(index)
                  setOpen(false)
                }}
                className='w-full text-left px-4 py-2 text-sm hover:bg-primary-soft transition-colors disabled:opacity-40 disabled:hover:bg-transparent'
                style={{
                  fontWeight: selected ? 600 : 400,
                  color: selected
                    ? "var(--color-primary)"
                    : "var(--color-muted)",
                }}
              >
                {month} {year}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default MonthPicker
