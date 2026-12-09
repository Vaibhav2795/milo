import { useId, useState, type FC, type FormEvent } from "react"
import { deleteRecurringTransaction, updateRecurringTransaction } from "../../api/recurring"
import { useCategories } from "../../hooks/useCategories"
import { ApiError } from "../../lib/apiClient"
import { longLabel, todayKey } from "../../lib/calendar"
import { formatSignedAmount } from "../../lib/formatInr"
import { refreshFinancialData } from "../../lib/refreshData"
import { transactionGlyph, transactionTone } from "../../lib/transactionDisplay"
import type { Frequency, RecurringSummary } from "../../types/chat"
import type { UpdateRecurringBody } from "../../types/recurring"
import { CategoryField } from "../CategoryField"
import { DatePicker } from "../DatePicker"
import { IconTile } from "../Glyph"
import Modal from "../Modal"
import { FREQUENCY } from "./ItemLine"

function toDateInput(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Who the money goes to or comes from, in words that fit the type. */
const PARTY = { EXPENSE: "Paid to", INCOME: "Received from", TRANSFER: "Sent to" } as const

const AMOUNT_COLOR = {
  EXPENSE: "var(--color-foreground)",
  INCOME: "var(--color-income)",
  TRANSFER: "var(--color-transfer)",
} as const

/** "every month", beside the amount. */
const EVERY: Record<Frequency, string> = { DAILY: "every day", WEEKLY: "every week", MONTHLY: "every month", YEARLY: "every year" }

type Busy = "save" | "pause" | "delete" | null

/**
 * One repeating payment, laid out like a transaction's receipt: what it is and
 * how much at the top, how often as a switch, then the details as rows. Change
 * any of them, pause or resume it, or delete it.
 */
export const RecurringSheet: FC<{
  item: RecurringSummary
  onClose: () => void
  onChanged: (item: RecurringSummary) => void
  onDeleted: () => void
}> = ({ item, onClose, onChanged, onDeleted }) => {
  const id = useId()
  const titleId = `${id}-title`
  const { categories } = useCategories()
  const initialCategory = categories.find((category) => category.name === item.category)?.id ?? ""
  const [merchant, setMerchant] = useState(item.merchant ?? "")
  const [amount, setAmount] = useState(item.amount)
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [frequency, setFrequency] = useState<Frequency>(item.frequency)
  const initialNext = toDateInput(item.nextRunDate)
  const [next, setNext] = useState(initialNext)
  const initialEnd = item.endDate ? toDateInput(item.endDate) : ""
  const [end, setEnd] = useState(initialEnd)
  const [busy, setBusy] = useState<Busy>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const chosenCategory = categoryId ?? initialCategory
  const categoryName = categories.find((category) => category.id === chosenCategory)?.name ?? item.category
  const cleanAmount = amount.replace(/[,\s₹]/g, "")
  const amountValid = /^\d{1,12}(?:\.\d{1,2})?$/.test(cleanAmount) && Number(cleanAmount) > 0
  // Dates as YYYY-MM-DD compare correctly as text.
  const endBeforeNext = end !== "" && next !== "" && end < next
  const valid = amountValid && merchant.trim().length > 0 && next !== "" && !endBeforeNext

  const body: UpdateRecurringBody = {}
  if (merchant.trim() !== (item.merchant ?? "")) body.merchant = merchant.trim()
  if (cleanAmount !== item.amount && Number(cleanAmount) !== Number(item.amount)) body.amount = cleanAmount
  if (chosenCategory !== initialCategory) body.categoryId = chosenCategory || null
  if (frequency !== item.frequency) body.frequency = frequency
  if (next !== initialNext) body.nextRunDate = new Date(`${next}T12:00:00`).toISOString()
  if (end !== initialEnd) body.endDate = end ? new Date(`${end}T12:00:00`).toISOString() : null
  const dirty = Object.keys(body).length > 0

  async function run(kind: Exclude<Busy, null>, change: UpdateRecurringBody | null) {
    setBusy(kind)
    setError(null)
    try {
      if (change === null) {
        await deleteRecurringTransaction(item.id)
        refreshFinancialData()
        onDeleted()
        return
      }
      const { data } = await updateRecurringTransaction(item.id, change)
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
    if (busy) return
    if (!dirty) return onClose()
    if (!valid) return
    void run("save", body)
  }

  const meta = item.isActive
    ? [FREQUENCY[frequency], next && `next ${longLabel(next)}`, end && `ends ${longLabel(end)}`]
    : ["Paused", end && `ends ${longLabel(end)}`]

  return (
    <Modal onClose={onClose} labelledBy={titleId} dismissible={busy === null}>
      {/* The header is also where a phone drags the sheet down from. */}
      <header className="detail-hero relative flex flex-col items-center text-center pt-1 pb-5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="detail-close absolute -top-1 -right-1 p-2 rounded-full text-subtle transition-colors"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
        <span className="detail-icon">
          <IconTile icon={transactionGlyph(item.type, categoryName)} tone={transactionTone(item.type, categoryName)} size={56} />
        </span>
        <div className="detail-titles min-w-0 max-w-full">
          <h2 id={titleId} className="detail-name mt-3 max-w-full truncate px-8 font-semibold text-foreground" style={{ fontSize: "var(--text-title-sm)" }}>
            {merchant.trim() || "No name yet"}
          </h2>
          <p className="detail-meta text-muted" style={{ fontSize: "var(--text-ui)" }}>
            {meta.filter(Boolean).join(" · ")}
          </p>
        </div>
        <p className="detail-amount tabular-nums font-bold" style={{ color: amountValid ? AMOUNT_COLOR[item.type] : "var(--color-subtle)" }} aria-live="polite">
          {amountValid ? formatSignedAmount(item.type, cleanAmount) : "₹ —"}
          <span className="detail-amount-every">{EVERY[frequency]}</span>
        </p>
      </header>

      <form onSubmit={save} noValidate className="flex flex-col gap-4">
        <div role="radiogroup" aria-label="How often" className="segmented flex rounded-xl p-1 gap-1">
          {(Object.keys(FREQUENCY) as Frequency[]).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={frequency === value}
              onClick={() => setFrequency(value)}
              className="flex-1 rounded-lg py-1.5 font-semibold transition-colors"
              style={{ fontSize: "var(--text-ui)" }}
            >
              {FREQUENCY[value]}
            </button>
          ))}
        </div>

        <div className="detail-group rounded-2xl">
          <label className={`detail-row ${!amountValid ? "invalid" : ""}`}>
            <span className="detail-label">Amount</span>
            <span className="detail-value flex items-baseline justify-end gap-0.5">
              <span className="text-muted" aria-hidden="true">
                ₹
              </span>
              <input
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                inputMode="decimal"
                aria-invalid={!amountValid}
                size={Math.max(amount.length, 2)}
                className="detail-input detail-amount-input tabular-nums font-semibold"
              />
            </span>
          </label>

          <label className="detail-row">
            <span className="detail-label">{PARTY[item.type]}</span>
            <input value={merchant} onChange={(event) => setMerchant(event.target.value)} placeholder="Add a name" className="detail-input detail-value" />
          </label>

          <CategoryField idPrefix={id} value={chosenCategory || null} categories={categories} onChange={setCategoryId} />

          <div className="detail-row">
            <label htmlFor={`${id}-next`} className="detail-label">
              Next payment
            </label>
            <DatePicker id={`${id}-next`} variant="row" value={next} onChange={setNext} min={todayKey()} />
          </div>

          <div className={`detail-row ${endBeforeNext ? "invalid" : ""}`}>
            <label htmlFor={`${id}-end`} className="detail-label">
              Last payment
            </label>
            <DatePicker id={`${id}-end`} variant="row" value={end} onChange={setEnd} min={next || undefined} placeholder="No end date" clearable />
          </div>
          {endBeforeNext && (
            <p className="detail-error" role="alert">
              The last payment can’t be before the next one.
            </p>
          )}
        </div>

        {error && (
          <p role="alert" className="text-danger" style={{ fontSize: "var(--text-ui)" }}>
            {error}
          </p>
        )}

        <div className="detail-footer flex flex-col gap-2">
          {confirmDelete ? (
            <div className="flex flex-col gap-2">
              <p className="text-muted text-center" style={{ fontSize: "var(--text-ui)" }}>
                This stops {merchant.trim() || "this payment"}. Past payments stay.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setConfirmDelete(false)}
                  className="btn-ghost flex-1 py-3 rounded-xl font-semibold disabled:opacity-60"
                  style={{ fontSize: "var(--text-ui)" }}
                >
                  Keep it
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void run("delete", null)}
                  className="btn-danger flex-1 py-3 rounded-xl font-semibold disabled:opacity-60"
                  style={{ fontSize: "var(--text-ui)" }}
                >
                  {busy === "delete" ? "Deleting…" : "Delete"}
                </button>
              </div>
            </div>
          ) : (
            <div className="detail-actions flex flex-col gap-2">
              <button
                type="submit"
                disabled={busy !== null || (dirty && !valid)}
                className={`${dirty ? "btn-primary" : "btn-ghost detail-done"} w-full py-3 rounded-xl font-semibold transition-colors disabled:opacity-60`}
                style={{ fontSize: "var(--text-title-sm)" }}
              >
                {busy === "save" ? "Saving…" : dirty ? "Save changes" : "Done"}
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void run("pause", { isActive: !item.isActive })}
                  disabled={busy !== null}
                  className="btn-ghost flex-1 py-2 rounded-xl font-semibold disabled:opacity-60"
                  style={{ fontSize: "var(--text-ui)" }}
                >
                  {busy === "pause" ? "Saving…" : item.isActive ? "Pause" : "Resume"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  disabled={busy !== null}
                  className="detail-delete flex-1 py-2 rounded-xl font-semibold disabled:opacity-60"
                  style={{ fontSize: "var(--text-ui)" }}
                >
                  Delete
                </button>
              </div>
            </div>
          )}
        </div>
      </form>
    </Modal>
  )
}
