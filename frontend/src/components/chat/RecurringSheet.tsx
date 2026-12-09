import { useId, useState, type FC, type FormEvent } from "react"
import { deleteRecurringTransaction, updateRecurringTransaction } from "../../api/recurring"
import { useCategories } from "../../hooks/useCategories"
import { ApiError } from "../../lib/apiClient"
import { refreshFinancialData } from "../../lib/refreshData"
import type { Frequency, RecurringSummary } from "../../types/chat"
import type { UpdateRecurringBody } from "../../types/recurring"
import Modal from "../Modal"
import { FREQUENCY } from "./ItemLine"

const labelClass = "block text-muted mb-1"
const labelStyle = { fontSize: "var(--text-2xs)", letterSpacing: "var(--tracking-label)", textTransform: "uppercase" as const, fontWeight: 600 }

function toDateInput(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

type Busy = "save" | "pause" | "delete" | null

/**
 * One repeating payment, opened from a list: change its name, amount, category,
 * how often and the next date; pause or resume it; or delete it.
 */
export const RecurringSheet: FC<{
  item: RecurringSummary
  onClose: () => void
  onChanged: (item: RecurringSummary) => void
  onDeleted: () => void
}> = ({ item, onClose, onChanged, onDeleted }) => {
  const id = useId()
  const { categories } = useCategories()
  const initialCategory = categories.find((category) => category.name === item.category)?.id ?? ""
  const [merchant, setMerchant] = useState(item.merchant ?? "")
  const [amount, setAmount] = useState(item.amount)
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [frequency, setFrequency] = useState<Frequency>(item.frequency)
  const [next, setNext] = useState(toDateInput(item.nextRunDate))
  const initialEnd = item.endDate ? toDateInput(item.endDate) : ""
  const [end, setEnd] = useState(initialEnd)
  const [busy, setBusy] = useState<Busy>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const chosenCategory = categoryId ?? initialCategory
  const cleanAmount = amount.replace(/[,\s₹]/g, "")
  const amountValid = /^\d{1,12}(?:\.\d{1,2})?$/.test(cleanAmount) && Number(cleanAmount) > 0
  // Dates as YYYY-MM-DD compare correctly as text.
  const endBeforeNext = end !== "" && next !== "" && end < next
  const valid = amountValid && merchant.trim().length > 0 && next !== "" && !endBeforeNext

  async function run(kind: Exclude<Busy, null>, body: UpdateRecurringBody | null) {
    setBusy(kind)
    setError(null)
    try {
      if (body === null) {
        await deleteRecurringTransaction(item.id)
        refreshFinancialData()
        onDeleted()
        return
      }
      const { data } = await updateRecurringTransaction(item.id, body)
      refreshFinancialData()
      onChanged({
        id: data.id,
        type: data.type,
        amount: data.amount,
        merchant: data.merchant,
        category: data.category?.name ?? null,
        frequency: data.frequency,
        nextRunDate: data.nextRunDate,
        endDate: data.endDate,
        isActive: data.isActive,
      })
      onClose()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Couldn’t save that. Try again.")
      setBusy(null)
    }
  }

  function save(event?: FormEvent) {
    event?.preventDefault()
    if (!valid || busy) return
    const body: UpdateRecurringBody = {}
    if (merchant.trim() !== (item.merchant ?? "")) body.merchant = merchant.trim()
    if (cleanAmount !== item.amount && Number(cleanAmount) !== Number(item.amount)) body.amount = cleanAmount
    if (chosenCategory !== initialCategory) body.categoryId = chosenCategory || null
    if (frequency !== item.frequency) body.frequency = frequency
    if (next !== toDateInput(item.nextRunDate)) body.nextRunDate = new Date(`${next}T12:00:00`).toISOString()
    if (end !== initialEnd) body.endDate = end ? new Date(`${end}T12:00:00`).toISOString() : null
    if (Object.keys(body).length === 0) return onClose()
    void run("save", body)
  }

  const title = item.merchant ?? "Repeating payment"

  return (
    <Modal onClose={onClose} labelledBy={`${id}-title`} dismissible={busy === null}>
      <h2 id={`${id}-title`} className="font-semibold pb-3 truncate" style={{ fontSize: "var(--text-title, 1.0625rem)" }}>
        {title}
        {!item.isActive && <span className="text-muted font-normal"> · Paused</span>}
      </h2>
      <form onSubmit={save} noValidate className="flex flex-col gap-3">
        <div className="edit-fields grid grid-cols-2 gap-3">
          <div className="edit-field col-span-2">
            <label htmlFor={`${id}-name`} className={labelClass} style={labelStyle}>
              Name
            </label>
            <input
              id={`${id}-name`}
              value={merchant}
              autoComplete="off"
              onChange={(event) => setMerchant(event.target.value)}
              className="field w-full rounded-xl px-3 py-2"
            />
          </div>
          <div className="edit-field">
            <label htmlFor={`${id}-amount`} className={labelClass} style={labelStyle}>
              Amount
            </label>
            <input
              id={`${id}-amount`}
              value={amount}
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={!amountValid}
              onChange={(event) => setAmount(event.target.value)}
              className="field w-full rounded-xl px-3 py-2 tabular-nums"
            />
          </div>
          <div className="edit-field">
            <label htmlFor={`${id}-category`} className={labelClass} style={labelStyle}>
              Category
            </label>
            <select
              id={`${id}-category`}
              value={chosenCategory}
              onChange={(event) => setCategoryId(event.target.value)}
              className="field w-full rounded-xl px-3 py-2"
            >
              <option value="">None</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <div className="edit-field">
            <label htmlFor={`${id}-frequency`} className={labelClass} style={labelStyle}>
              How often
            </label>
            <select
              id={`${id}-frequency`}
              value={frequency}
              onChange={(event) => setFrequency(event.target.value as Frequency)}
              className="field w-full rounded-xl px-3 py-2"
            >
              {(Object.keys(FREQUENCY) as Frequency[]).map((value) => (
                <option key={value} value={value}>
                  {FREQUENCY[value]}
                </option>
              ))}
            </select>
          </div>
          <div className="edit-field">
            <label htmlFor={`${id}-next`} className={labelClass} style={labelStyle}>
              Next payment
            </label>
            <input
              id={`${id}-next`}
              type="date"
              value={next}
              min={toDateInput(new Date().toISOString())}
              onChange={(event) => setNext(event.target.value)}
              className="field w-full rounded-xl px-3 py-2"
            />
          </div>
          <div className="edit-field col-span-2">
            <label htmlFor={`${id}-end`} className={labelClass} style={labelStyle}>
              Last payment (optional)
            </label>
            <input
              id={`${id}-end`}
              type="date"
              value={end}
              min={next || undefined}
              onChange={(event) => setEnd(event.target.value)}
              data-empty={end === "" || undefined}
              aria-invalid={endBeforeNext || undefined}
              aria-describedby={endBeforeNext ? `${id}-end-error` : undefined}
              className="field w-full rounded-xl px-3 py-2"
            />
            {endBeforeNext && (
              <p id={`${id}-end-error`} className="text-danger mt-1" style={{ fontSize: "var(--text-2xs)" }}>
                The last payment can’t be before the next one.
              </p>
            )}
          </div>
        </div>
        {error && (
          <p role="alert" className="text-danger" style={{ fontSize: "var(--text-ui)" }}>
            {error}
          </p>
        )}
        {confirmDelete ? (
          <div className="sheet-buttons flex items-center justify-end gap-2">
            <span className="flex-1 text-muted" style={{ fontSize: "var(--text-ui)" }}>
              Delete {title}? Past payments stay.
            </span>
            <button type="button" onClick={() => setConfirmDelete(false)} disabled={busy !== null} className="btn-ghost rounded-xl px-3.5 py-2 font-semibold" style={{ fontSize: "var(--text-ui)" }}>
              Keep
            </button>
            <button type="button" onClick={() => void run("delete", null)} disabled={busy !== null} className="btn-danger rounded-xl px-4 py-2 font-semibold" style={{ fontSize: "var(--text-ui)" }}>
              {busy === "delete" ? "Deleting…" : "Delete"}
            </button>
          </div>
        ) : (
          <div className="sheet-buttons flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              disabled={busy !== null}
              className="btn-ghost rounded-xl px-3 py-2 font-semibold"
              style={{ fontSize: "var(--text-ui)", color: "var(--color-danger)" }}
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => void run("pause", { isActive: !item.isActive })}
              disabled={busy !== null}
              className="btn-ghost rounded-xl px-3 py-2 font-semibold"
              style={{ fontSize: "var(--text-ui)" }}
            >
              {busy === "pause" ? "Saving…" : item.isActive ? "Pause" : "Resume"}
            </button>
            <button
              type="submit"
              disabled={!valid || busy !== null}
              className="btn-primary flex-1 rounded-xl px-4 py-2 font-semibold disabled:opacity-60"
              style={{ fontSize: "var(--text-ui)" }}
            >
              {busy === "save" ? "Saving…" : "Save"}
            </button>
          </div>
        )}
      </form>
    </Modal>
  )
}
