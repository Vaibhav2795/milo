import { useEffect, useRef, useState, type FC } from "react"
import { addCategory } from "../../hooks/useCategories"
import { ApiError } from "../../lib/apiClient"
import { useWords } from "../../lib/cardWords"
import type { Category } from "../../types/category"
import { Glyph } from "../Glyph"

/**
 * "+ New category" at the foot of a category list. Tapping it turns it into a
 * name field; Add makes the category (Milo picks its icon) and hands it back,
 * so the list can pick it straight away. A name they already have hands back
 * that one instead of failing.
 */
export const NewCategory: FC<{
  onMade: (category: Category) => void
  compact?: boolean
  /** Start with the name field open (a select's "New category…" was chosen). */
  open?: boolean
  onCancel?: () => void
}> = ({ onMade, compact = false, open = false, onCancel }) => {
  const w = useWords()
  const [typing, setTyping] = useState(open)
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (typing) input.current?.focus()
  }, [typing])

  // Not a <form>: this sits inside other forms (the edit card), and forms can't nest.
  async function submit() {
    const clean = name.trim()
    if (!clean || busy) return
    setBusy(true)
    setError(null)
    try {
      const { category } = await addCategory(clean)
      setName("")
      setTyping(false)
      onMade(category)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Couldn’t add it. Try again.")
    } finally {
      setBusy(false)
    }
  }

  if (!typing) {
    return (
      <button
        type="button"
        className={`new-category flex w-full items-center gap-2.5 rounded-xl text-left ${compact ? "px-2 py-1.5" : "px-3 py-2.5"}`}
        onClick={(event) => {
          event.stopPropagation()
          setTyping(true)
        }}
      >
        <span className="new-category-icon inline-flex items-center justify-center rounded-lg" aria-hidden="true">
          <Glyph name="plus" size={16} />
        </span>
        <span className="font-medium" style={{ fontSize: "var(--text-ui)" }}>
          {w.newCategory}
        </span>
      </button>
    )
  }

  return (
    <div role="group" aria-label={w.newCategory} className="new-category-form flex flex-col gap-1.5 p-1" onClick={(event) => event.stopPropagation()}>
      <div className="flex items-center gap-1.5">
        <input
          ref={input}
          value={name}
          maxLength={30}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            // Keep the list's own keys (arrows, Escape) out of the field.
            event.stopPropagation()
            if (event.key === "Enter") {
              event.preventDefault()
              void submit()
            } else if (event.key === "Escape") {
              event.preventDefault()
              setTyping(false)
              setError(null)
              onCancel?.()
            }
          }}
          placeholder={w.newCategoryHint}
          aria-label={w.newCategory}
          aria-invalid={error ? true : undefined}
          enterKeyHint="done"
          className="field min-w-0 flex-1 rounded-xl px-3 py-2"
          style={{ fontSize: "var(--text-ui)" }}
        />
        <button
          type="button"
          onClick={() => void submit()}
          className="btn-primary shrink-0 rounded-xl px-3 py-2 font-semibold disabled:opacity-60"
          style={{ fontSize: "var(--text-ui)" }}
          disabled={!name.trim() || busy}
          aria-busy={busy}>
          {w.add}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-danger px-1" style={{ fontSize: "var(--text-caption, 0.8125rem)" }}>
          {error}
        </p>
      )}
    </div>
  )
}
