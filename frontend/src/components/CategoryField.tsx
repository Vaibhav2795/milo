import { useState, type FC } from "react"
import { categoryGlyph, categoryTone } from "../lib/transactionDisplay"
import { IconTile } from "./Glyph"
import { NewCategory } from "./chat/NewCategory"
import type { Category } from "../types/category"

type Props = {
  /** For the grid's id; unique within the sheet. */
  idPrefix: string
  value: string | null
  categories: Category[]
  onChange: (id: string) => void
}

/**
 * A sheet row for the category: the chosen one with its icon, and a tap opens
 * the grid of icons below it (and "New category"). Used by the transaction
 * and repeating-payment sheets, so both pick categories the same way.
 * Renders rows; put it inside a `.detail-group`.
 */
export const CategoryField: FC<Props> = ({ idPrefix, value, categories, onChange }) => {
  const [picking, setPicking] = useState(false)
  const category = categories.find((item) => item.id === value) ?? null
  const gridId = `${idPrefix}-categories`

  return (
    <>
      <button
        type="button"
        className="detail-row w-full text-left"
        aria-expanded={picking}
        aria-controls={gridId}
        onClick={() => setPicking((open) => !open)}
      >
        <span className="detail-label">Category</span>
        <span className="detail-value flex items-center justify-end gap-2 min-w-0">
          {category ? (
            <>
              <IconTile icon={categoryGlyph(category.name)} tone={categoryTone(category.name)} size={24} />
              <span className="truncate font-medium text-foreground">{category.name}</span>
            </>
          ) : (
            <span className="font-semibold" style={{ color: "var(--color-accent)" }}>
              Choose
            </span>
          )}
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            aria-hidden="true"
            className="shrink-0 text-subtle transition-transform"
            style={{ transform: picking ? "rotate(180deg)" : undefined }}
          >
            <path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>
      {picking && (
        <div id={gridId} role="radiogroup" aria-label="Category" className="category-grid grid grid-cols-4 gap-1 p-2">
          {categories.map((item) => (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={item.id === value}
              onClick={() => {
                onChange(item.id)
                setPicking(false)
              }}
              className="category-tile flex flex-col items-center gap-1 rounded-xl px-1 py-2"
            >
              <IconTile icon={categoryGlyph(item.name)} tone={categoryTone(item.name)} size={36} />
              <span className="w-full truncate text-center" style={{ fontSize: "var(--text-2xs)" }}>
                {item.name}
              </span>
            </button>
          ))}
        </div>
      )}
      {picking && (
        <div className="px-2 pb-2">
          <NewCategory
            onMade={(made) => {
              onChange(made.id)
              setPicking(false)
            }}
          />
        </div>
      )}
    </>
  )
}
