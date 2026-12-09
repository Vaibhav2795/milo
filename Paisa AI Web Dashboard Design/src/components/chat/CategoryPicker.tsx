import { useCallback, useEffect, useId, useRef, useState, type FC, type KeyboardEvent } from "react"
import { useWords } from "../../lib/cardWords"
import { categoryGlyph, categoryTone } from "../../lib/transactionDisplay"
import { useDismissOnOutside } from "../../lib/useDismissOnOutside"
import type { Category } from "../../types/category"
import { Glyph, IconTile } from "../Glyph"
import { NewCategory } from "./NewCategory"

/** "Other" or nothing: Milo couldn't place it, so the chip asks to be set. */
export function needsCategory(category: string | null | undefined): boolean {
  return !category || category.trim().toLowerCase() === "other"
}

type Props = {
  category: string | null
  categories: Category[]
  disabled?: boolean
  onPick: (category: Category) => void
}

/**
 * The category on a saved row, as a chip that opens the list. It sits above
 * the row's own tap target, so tapping it doesn't open the details sheet.
 */
export const CategoryPicker: FC<Props> = ({ category, categories, disabled, onPick }) => {
  const w = useWords()
  const [open, setOpen] = useState(false)
  const [upward, setUpward] = useState(false)
  const [active, setActive] = useState(0)
  const box = useRef<HTMLSpanElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const listId = useId()
  const close = useCallback(() => setOpen(false), [])
  useDismissOnOutside(open, box, close)

  const unset = needsCategory(category)
  const options = [...categories].sort((a, b) => Number(needsCategory(a.name)) - Number(needsCategory(b.name)) || a.name.localeCompare(b.name))

  function show() {
    const rect = button.current?.getBoundingClientRect()
    // Open toward the room: the composer covers the bottom of the screen, so
    // without a full list's height below, open upward if there's more room there.
    if (rect) {
      const below = window.innerHeight - rect.bottom - 120
      const above = rect.top - 80
      setUpward(below < 320 && above > below)
    } else setUpward(false)
    // Unset: start at the top of the list, not at "Other" at the bottom.
    const current = unset ? -1 : options.findIndex((option) => option.name === category)
    setActive(current >= 0 ? current : 0)
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    list.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView?.({ block: "nearest" })
  }, [open, active])

  function pick(option: Category) {
    setOpen(false)
    button.current?.focus()
    if (option.name !== category) onPick(option)
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      const step = event.key === "ArrowDown" ? 1 : -1
      setActive((index) => (index + step + options.length) % options.length)
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault()
      setActive(event.key === "Home" ? 0 : options.length - 1)
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      const option = options[active]
      if (option) pick(option)
    } else if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      button.current?.focus()
    }
  }

  return (
    <span ref={box} className="category-picker relative inline-flex min-w-0">
      <button
        ref={button}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={unset ? w.setCategory : `${w.changeCategory}: ${category}`}
        onClick={(event) => {
          event.stopPropagation()
          if (open) setOpen(false)
          else show()
        }}
        className={`category-chip inline-flex items-center gap-0.5 rounded-md min-w-0 ${unset ? "unset" : ""}`}
      >
        <span className="truncate">{unset ? w.setCategory : category}</span>
        {/* The tinted "Set category" pill reads as a button already; a named one gets a chevron. */}
        {!unset && (
          <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true" className="shrink-0">
            <path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>
      {open && (
        <div
          className={`category-list popover absolute left-0 w-60 rounded-2xl p-1.5 flex flex-col ${upward ? "bottom-full mb-1.5" : "top-full mt-1.5"}`}
          style={{ maxHeight: "min(21rem, 50vh)", transformOrigin: upward ? "bottom left" : "top left" }}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return
            event.preventDefault()
            event.stopPropagation()
            setOpen(false)
            button.current?.focus()
          }}
        >
        <ul
          ref={list}
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-label={w.changeCategory}
          aria-activedescendant={`${listId}-${active}`}
          onKeyDown={onKeyDown}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          {options.map((option, index) => (
            <li
              key={option.id}
              id={`${listId}-${index}`}
              data-index={index}
              role="option"
              aria-selected={option.name === category}
              onPointerEnter={() => setActive(index)}
              onClick={(event) => {
                event.stopPropagation()
                pick(option)
              }}
              className={`command-option flex items-center gap-2.5 rounded-xl px-2 py-1.5 cursor-pointer ${index === active ? "active" : ""}`}
            >
              <IconTile icon={categoryGlyph(option.name)} tone={categoryTone(option.name)} size={28} />
              <span className="flex-1 truncate font-medium text-foreground" style={{ fontSize: "var(--text-ui)" }}>
                {option.name}
              </span>
              {option.name === category && (
                <span className="text-muted" aria-hidden="true">
                  <Glyph name="check" size={16} />
                </span>
              )}
            </li>
          ))}
        </ul>
        <div className="category-list-foot shrink-0">
          <NewCategory compact onMade={pick} />
        </div>
        </div>
      )}
    </span>
  )
}
