import { useState, type FC } from "react"
import { categoryUsage } from "../../api/categories"
import { changeCategoryName, removeCategory, useCategories } from "../../hooks/useCategories"
import { ApiError } from "../../lib/apiClient"
import { refreshFinancialData } from "../../lib/refreshData"
import { categoryGlyph, categoryTone } from "../../lib/transactionDisplay"
import type { Category, CategoryUsage } from "../../types/category"
import { IconTile } from "../Glyph"
import { NewCategory } from "../chat/NewCategory"

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`

/** What deleting would do, in words: "3 transactions move to Other. Its budget goes." */
export function describeUsage(usage: CategoryUsage): string {
  const parts: string[] = []
  if (usage.transactions > 0) parts.push(`${plural(usage.transactions, "transaction")} will move to Other.`)
  const gone = [usage.budgets > 0 ? "its budget" : null, usage.rules > 0 ? plural(usage.rules, "merchant rule") : null].filter(Boolean)
  if (gone.length > 0) parts.push(`${gone.join(" and ")} will be removed.`.replace(/^./, (c) => c.toUpperCase()))
  return parts.length > 0 ? parts.join(" ") : "Nothing uses it yet."
}

/**
 * The categories someone made themselves: add, rename, delete. Built-in ones
 * aren't listed; they can't be changed.
 */
export const MyCategories: FC = () => {
  const { categories, isLoading, error } = useCategories()
  const own = categories.filter((category) => category.custom)

  return (
    <section
      className="settings-card"
      aria-labelledby="my-categories-title"
    >
      <h2
        id="my-categories-title"
        className="font-bold text-foreground mb-1"
        style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title-sm)", letterSpacing: "var(--tracking-display)" }}
      >
        Your categories
      </h2>
      <p className="text-sm text-muted mb-4">
        Add your own alongside Food, Shopping and the rest; Milo picks an icon from the name. You can also just tell
        Milo: “create a category called Food and Supplements”.
      </p>

      {isLoading && <p className="text-sm text-subtle">Loading…</p>}
      {!isLoading && error && <p className="text-sm text-danger">{error}</p>}

      {own.length > 0 && (
        <ul className="flex flex-col mb-2" aria-label="Your categories">
          {own.map((category) => (
            <CategoryRow key={category.id} category={category} />
          ))}
        </ul>
      )}
      {!isLoading && !error && own.length === 0 && <p className="text-sm text-subtle mb-2">You haven’t made any yet.</p>}

      <NewCategory onMade={() => undefined} />
    </section>
  )
}

type Mode = { kind: "idle" } | { kind: "renaming"; name: string } | { kind: "confirming"; usage: CategoryUsage | null } | { kind: "busy" }

const CategoryRow: FC<{ category: Category }> = ({ category }) => {
  const [mode, setMode] = useState<Mode>({ kind: "idle" })
  const [error, setError] = useState<string | null>(null)

  async function askToDelete() {
    setError(null)
    setMode({ kind: "confirming", usage: null })
    try {
      const usage = await categoryUsage(category.id)
      setMode((current) => (current.kind === "confirming" ? { kind: "confirming", usage } : current))
    } catch {
      // Still let them delete; just without the counts.
      setMode((current) => (current.kind === "confirming" ? { kind: "confirming", usage: { transactions: -1, budgets: 0, rules: 0 } } : current))
    }
  }

  async function run(action: () => Promise<unknown>, fallback: string) {
    setMode({ kind: "busy" })
    setError(null)
    try {
      await action()
      setMode({ kind: "idle" })
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : fallback)
      setMode({ kind: "idle" })
    }
  }

  const busy = mode.kind === "busy"

  return (
    <li className="my-category flex flex-col gap-2 py-2.5">
      <div className="flex items-center gap-3 min-w-0">
        <IconTile icon={categoryGlyph(category.name)} tone={categoryTone(category.name)} size={32} />
        {mode.kind === "renaming" ? (
          <form
            className="flex flex-1 items-center gap-2 min-w-0"
            onSubmit={(event) => {
              event.preventDefault()
              const name = mode.name.trim()
              if (!name || name === category.name) return setMode({ kind: "idle" })
              void run(() => changeCategoryName(category.id, name), "Couldn’t rename it. Try again.")
            }}
          >
            <input
              autoFocus
              value={mode.name}
              maxLength={30}
              aria-label={`New name for ${category.name}`}
              onChange={(event) => setMode({ kind: "renaming", name: event.target.value })}
              onKeyDown={(event) => event.key === "Escape" && setMode({ kind: "idle" })}
              className="field min-w-0 flex-1 rounded-xl px-3 py-1.5 text-sm"
            />
            <button type="button" className="btn-ghost rounded-xl px-3 py-1.5 text-sm font-semibold" onClick={() => setMode({ kind: "idle" })}>
              Cancel
            </button>
            <button type="submit" className="btn-primary rounded-xl px-3 py-1.5 text-sm font-semibold" disabled={!mode.name.trim()}>
              Save
            </button>
          </form>
        ) : (
          <>
            <span className="flex-1 min-w-0 break-words text-sm font-medium text-foreground">{category.name}</span>
            {mode.kind !== "confirming" && (
              <span className="flex shrink-0 gap-1">
                <button
                  type="button"
                  disabled={busy}
                  className="row-action btn-ghost rounded-xl px-2.5 py-1.5 text-sm font-semibold disabled:opacity-60"
                  aria-label={`Rename ${category.name}`}
                  title="Rename"
                  onClick={() => setMode({ kind: "renaming", name: category.name })}
                >
                  <span className="row-action-word">Rename</span>
                  <svg className="row-action-icon" width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
                    <path d="M12.5 4.5l3 3M4 16l.7-3.3L13.2 4.2a1.4 1.4 0 0 1 2 0l.6.6a1.4 1.4 0 0 1 0 2L7.3 15.3 4 16z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" />
                  </svg>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="row-action btn-ghost rounded-xl px-2.5 py-1.5 text-sm font-semibold text-danger disabled:opacity-60"
                  aria-label={`Delete ${category.name}`}
                  title="Delete"
                  onClick={() => void askToDelete()}
                >
                  <span className="row-action-word">Delete</span>
                  <svg className="row-action-icon" width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
                    <path d="M3.5 5.5h13M8 5.5V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M5.5 5.5l.7 10.1a1.5 1.5 0 0 0 1.5 1.4h4.6a1.5 1.5 0 0 0 1.5-1.4l.7-10.1M8.5 8.5v5M11.5 8.5v5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </span>
            )}
          </>
        )}
      </div>

      {mode.kind === "confirming" && (
        <div className="flex flex-wrap items-center gap-2 pl-11" role="alert">
          <p className="text-sm text-foreground basis-full">
            Delete {category.name}?{" "}
            {mode.usage === null ? "Checking what uses it…" : mode.usage.transactions < 0 ? "Its transactions will move to Other." : describeUsage(mode.usage)}
          </p>
          <button type="button" className="btn-ghost rounded-xl px-3 py-1.5 text-sm font-semibold" onClick={() => setMode({ kind: "idle" })}>
            Keep it
          </button>
          <button
            type="button"
            className="btn-danger rounded-xl px-3 py-1.5 text-sm font-semibold"
            onClick={() =>
              void run(async () => {
                await removeCategory(category.id)
                refreshFinancialData()
              }, "Couldn’t delete it. Try again.")
            }
          >
            Delete
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger pl-11">
          {error}
        </p>
      )}
    </li>
  )
}
