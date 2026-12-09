import Modal from "../Modal"
import { FieldsSkeleton } from "../Skeleton"
import { type FC, type FormEvent, useEffect, useId, useState } from "react"
import { deleteTransaction, getTransaction, updateTransaction } from "../../api/transactions"
import { ApiError } from "../../lib/apiClient"
import { askMilo } from "../../lib/askMilo"
import { countBankSms } from "../../lib/bankSms"
import { formatInr, formatSignedAmount } from "../../lib/formatInr"
import { categoryGlyph, categoryTone, transactionGlyph, transactionTone } from "../../lib/transactionDisplay"
import { Glyph, IconTile, type GlyphName } from "../Glyph"
import type { TransactionType } from "../../types/dashboard"
import type { TransactionRecord, UpdateTransactionBody } from "../../types/transaction"
import { NewCategory } from "../chat/NewCategory"
import type { Category } from "../../types/category"

type Props = {
  transactionId: string
  categories: Category[]
  onClose: () => void
  /** After a save or delete: what to tell the user, and the saved transaction (absent when deleted). */
  onChanged: (message?: string, updated?: TransactionRecord) => void
}

const TYPES: { value: TransactionType; label: string }[] = [
  { value: "EXPENSE", label: "Expense" },
  { value: "INCOME", label: "Income" },
  { value: "TRANSFER", label: "Transfer" },
]

/** Who the money went to or came from, in words that fit the type. */
const PARTY: Record<TransactionType, string> = { EXPENSE: "Paid to", INCOME: "Received from", TRANSFER: "Sent to" }

const AMOUNT_COLOR: Record<TransactionType, string> = {
  EXPENSE: "var(--color-foreground)",
  INCOME: "var(--color-income)",
  TRANSFER: "var(--color-transfer)",
}

type Form = { type: TransactionType; amount: string; merchant: string; categoryId: string; date: string; note: string }

function toDateInput(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** "Fri, 4 Dec 2026" from the date field's "2026-12-04". */
function longDate(day: string): string {
  const date = new Date(`${day}T12:00:00`)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(date)
}

/** Where the transaction came from, so the user knows what Milo read it from. */
function origin(transaction: TransactionRecord): { icon: GlyphName; label: string; original: string | null } {
  const raw = transaction.rawInput?.trim() || null
  if (raw?.startsWith("Photo:")) return { icon: "camera", label: "Read from a photo", original: null }
  if (raw && countBankSms(raw) > 0) return { icon: "bank", label: "From a bank SMS", original: raw }
  if (transaction.source === "TELEGRAM") return { icon: "sparkle", label: "Added on Telegram", original: raw }
  if (raw) return { icon: "sparkle", label: "Added in chat", original: raw }
  return { icon: "plus", label: "Added by hand", original: null }
}

/** "Chai: ₹30 → ₹123", "Chai moved to Food", or "Chai updated". */
export function describeChange(before: TransactionRecord, after: TransactionRecord): string {
  const name = after.merchant || before.merchant || "Transaction"
  if (Number(before.amount) !== Number(after.amount)) return `${name}: ${formatInr(before.amount)} → ${formatInr(after.amount)}`
  if ((before.category?.name ?? null) !== (after.category?.name ?? null) && after.category?.name) return `${name} moved to ${after.category.name}`
  if (before.merchant !== after.merchant && after.merchant) return `Renamed to ${after.merchant}`
  return `${name} updated`
}

function validAmount(value: string): boolean {
  const amount = value.trim().replace(/,/g, "")
  return /^\d+(\.\d{1,2})?$/.test(amount) && Number(amount) > 0
}

const TransactionDetail: FC<Props> = ({ transactionId, categories, onClose, onChanged }) => {
  const [transaction, setTransaction] = useState<TransactionRecord | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [initial, setInitial] = useState<Form | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [picking, setPicking] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [touchedAmount, setTouchedAmount] = useState(false)
  const ids = useId()

  useEffect(() => {
    const controller = new AbortController()
    setIsLoading(true)
    setError(null)
    getTransaction(transactionId, controller.signal)
      .then((response) => {
        const item = response.data
        const loaded: Form = {
          type: item.type,
          amount: item.amount,
          merchant: item.merchant ?? "",
          categoryId: item.category?.id ?? item.categoryId ?? "",
          date: toDateInput(item.transactionDate),
          note: item.description ?? "",
        }
        setTransaction(item)
        setInitial(loaded)
        setForm(loaded)
        setIsLoading(false)
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return
        setError(caught instanceof ApiError ? caught.message : "Couldn’t load this transaction.")
        setIsLoading(false)
      })
    return () => controller.abort()
  }, [transactionId])

  const categoryChoices = [...categories]
  if (transaction?.category && !categoryChoices.some((category) => category.id === transaction.category?.id)) {
    const { id, name, slug, icon } = transaction.category
    categoryChoices.push({ id, name, slug, icon })
  }

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((current) => (current ? { ...current, [key]: value } : current))
  const dirty = form !== null && initial !== null && (Object.keys(form) as (keyof Form)[]).some((key) => form[key] !== initial[key])
  const amountOk = form ? validAmount(form.amount) : true
  const category = categoryChoices.find((item) => item.id === form?.categoryId) ?? null

  async function save(event?: FormEvent) {
    event?.preventDefault()
    if (!transaction || !form) return
    if (!dirty) {
      onClose()
      return
    }
    if (!amountOk) {
      setTouchedAmount(true)
      return
    }
    const body: UpdateTransactionBody = {
      merchant: form.merchant.trim() || null,
      amount: form.amount.trim().replace(/,/g, ""),
      type: form.type,
      categoryId: form.categoryId || null,
      description: form.note.trim() || null,
    }
    if (form.date) {
      const parsed = new Date(`${form.date}T00:00:00.000Z`)
      if (!Number.isNaN(parsed.getTime())) body.transactionDate = parsed.toISOString()
    }
    setSaving(true)
    setError(null)
    try {
      const updated = await updateTransaction(transaction.id, body)
      setTransaction(updated.data)
      // The reply may leave the category out: fill it in from the list, so the new name shows.
      const picked = categoryChoices.find((choice) => choice.id === updated.data.categoryId)
      const saved: TransactionRecord = updated.data.category || !picked
        ? updated.data
        : { ...updated.data, category: { createdAt: "", updatedAt: "", ...picked } as TransactionRecord["category"] }
      onChanged(describeChange(transaction, saved), saved)
      onClose()
    } catch (caught: unknown) {
      setError(caught instanceof ApiError ? caught.message : "Couldn’t update this transaction.")
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!transaction) return
    setSaving(true)
    setError(null)
    try {
      await deleteTransaction(transaction.id)
      onChanged("Transaction deleted")
      onClose()
    } catch (caught: unknown) {
      setError(caught instanceof ApiError ? caught.message : "Couldn’t delete this transaction.")
      setSaving(false)
    }
  }

  const from = transaction ? origin(transaction) : null
  const titleId = `${ids}-title`

  return (
    <Modal onClose={onClose} labelledBy={titleId} dismissible={!saving}>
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

        {!form && (
          <h2 id={titleId} className="sr-only">
            Transaction
          </h2>
        )}

        {form && (
          <>
            {/* Centred on wide screens; on a phone one row: icon, name and date, amount. */}
            <span className="detail-icon">
              <IconTile icon={transactionGlyph(form.type, category?.name)} tone={transactionTone(form.type, category?.name)} size={56} />
            </span>
            <div className="detail-titles min-w-0 max-w-full">
              <h2
                id={titleId}
                className="detail-name mt-3 max-w-full truncate px-8 font-semibold text-foreground"
                style={{ fontSize: "var(--text-title-sm)" }}
              >
                {form.merchant.trim() || "No name yet"}
              </h2>
              <p className="detail-meta text-muted" style={{ fontSize: "var(--text-ui)" }}>
                {[form.type === "EXPENSE" ? (category?.name ?? "No category") : TYPES.find((item) => item.value === form.type)?.label, longDate(form.date)]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <p
              className="detail-amount tabular-nums font-bold"
              style={{ color: amountOk ? AMOUNT_COLOR[form.type] : "var(--color-subtle)" }}
              aria-live="polite"
            >
              {amountOk ? formatSignedAmount(form.type, form.amount.replace(/,/g, "")) : "₹ —"}
            </p>
            <div data-no-sheet-drag className="detail-extras flex flex-wrap justify-center items-center gap-2">
            {from && (
              <p className="source-chip mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1" style={{ fontSize: "var(--text-2xs)" }}>
                <Glyph name={from.icon} size={12} />
                {from.label}
              </p>
            )}
            {transaction?.type === "EXPENSE" && (transaction.merchant || transaction.category) && (
              <div className="detail-digs mt-3 flex flex-wrap justify-center gap-2">
                {[transaction.merchant, transaction.category?.name].filter(Boolean).map((name) => (
                  <button
                    key={name}
                    type="button"
                    className="dig-chip rounded-full px-3 py-1.5 font-semibold"
                    style={{ fontSize: "var(--text-ui)" }}
                    onClick={() => {
                      onClose()
                      askMilo(`/expenses ${name} month`)
                    }}
                  >
                    All {name} this month
                  </button>
                ))}
              </div>
            )}
            </div>
          </>
        )}
      </header>

      {isLoading && <FieldsSkeleton label="Loading transaction" rows={4} />}

      {!isLoading && error && !transaction && <p className="text-sm text-muted">{error}</p>}

      {transaction && form && (
        <form onSubmit={(event) => void save(event)} className="flex flex-col gap-4" noValidate>
          <div role="radiogroup" aria-label="Type" className="segmented flex rounded-xl p-1 gap-1">
            {TYPES.map((item) => (
              <button
                key={item.value}
                type="button"
                role="radio"
                aria-checked={form.type === item.value}
                onClick={() => set("type", item.value)}
                className="flex-1 rounded-lg py-1.5 font-semibold transition-colors"
                style={{ fontSize: "var(--text-ui)" }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="detail-group rounded-2xl">
            <label className={`detail-row ${touchedAmount && !amountOk ? "invalid" : ""}`}>
              <span className="detail-label">Amount</span>
              <span className="detail-value flex items-baseline justify-end gap-0.5">
                <span className="text-muted" aria-hidden="true">
                  ₹
                </span>
                <input
                  value={form.amount}
                  onChange={(event) => set("amount", event.target.value)}
                  onBlur={() => setTouchedAmount(true)}
                  inputMode="decimal"
                  aria-invalid={touchedAmount && !amountOk}
                  aria-describedby={touchedAmount && !amountOk ? `${ids}-amount-error` : undefined}
                  size={Math.max(form.amount.length, 2)}
                  className="detail-input detail-amount-input tabular-nums font-semibold"
                />
              </span>
            </label>
            {touchedAmount && !amountOk && (
              <p id={`${ids}-amount-error`} className="detail-error" role="alert">
                Enter an amount above zero, like 450 or 1,299.50.
              </p>
            )}

            <label className="detail-row">
              <span className="detail-label">{PARTY[form.type]}</span>
              <input
                value={form.merchant}
                onChange={(event) => set("merchant", event.target.value)}
                placeholder="Add a name"
                className="detail-input detail-value"
              />
            </label>

            <button
              type="button"
              className="detail-row w-full text-left"
              aria-expanded={picking}
              aria-controls={`${ids}-categories`}
              onClick={() => setPicking((value) => !value)}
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
              <div id={`${ids}-categories`} role="radiogroup" aria-label="Category" className="category-grid grid grid-cols-4 gap-1 p-2">
                {categoryChoices.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={item.id === form.categoryId}
                    onClick={() => {
                      set("categoryId", item.id)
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
                    set("categoryId", made.id)
                    setPicking(false)
                  }}
                />
              </div>
            )}

            <label className="detail-row">
              <span className="detail-label">Date</span>
              <input type="date" value={form.date} onChange={(event) => set("date", event.target.value)} className="detail-input detail-value" />
            </label>

            <label className="detail-row">
              <span className="detail-label">Note</span>
              <input
                value={form.note}
                onChange={(event) => set("note", event.target.value)}
                placeholder="Add a note"
                className="detail-input detail-value"
              />
            </label>
          </div>

          {from?.original && (
            <details className="original-message rounded-2xl">
              <summary className="flex items-center gap-2 px-4 py-3 font-medium text-muted cursor-pointer" style={{ fontSize: "var(--text-ui)" }}>
                <Glyph name="clipboard" size={14} />
                Original message
              </summary>
              <p className="px-4 pb-4 whitespace-pre-wrap text-muted" style={{ fontSize: "var(--text-ui)" }}>
                {from.original}
              </p>
            </details>
          )}

          {error && (
            <p className="text-danger" role="alert" style={{ fontSize: "var(--text-ui)" }}>
              {error}
            </p>
          )}

          <div className="detail-footer flex flex-col gap-2">
            {confirmDelete ? (
              <div className="flex flex-col gap-2">
                <p className="text-muted text-center" style={{ fontSize: "var(--text-ui)" }}>
                  This permanently removes the transaction and updates your budgets.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDelete(false)}
                    className="btn-ghost flex-1 py-3 rounded-xl font-semibold disabled:opacity-60"
                    style={{ fontSize: "var(--text-ui)" }}
                  >
                    Keep it
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void remove()}
                    className="btn-danger flex-1 py-3 rounded-xl font-semibold disabled:opacity-60"
                    style={{ fontSize: "var(--text-ui)" }}
                  >
                    {saving ? "Deleting…" : "Delete"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="detail-actions flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className={`${dirty ? "btn-primary" : "btn-ghost detail-done"} w-full py-3 rounded-xl font-semibold transition-colors disabled:opacity-60`}
                  style={{ fontSize: "var(--text-title-sm)" }}
                >
                  {saving ? "Saving…" : dirty ? "Save changes" : "Done"}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Delete transaction"
                  className="detail-delete w-full py-2 rounded-xl font-semibold disabled:opacity-60"
                  style={{ fontSize: "var(--text-ui)" }}
                >
                  <span className="delete-long">Delete transaction</span>
                  <span className="delete-short">Delete</span>
                </button>
              </div>
            )}
          </div>
        </form>
      )}
    </Modal>
  )
}

export default TransactionDetail
