import Modal from "../Modal"
import { type FC, useRef, useState } from "react"
import { useCategories } from "../../hooks/useCategories"
import { isPositiveDecimal } from "../../lib/money"
import { dateInputToIso, isoToDateInput } from "../../lib/scheduleDate"
import type { Category } from "../../types/category"
import type {
  CreateRecurringBody,
  RecurringFrequency,
  RecurringTransaction,
  RecurringTransactionType,
  UpdateRecurringBody,
} from "../../types/recurring"

type Props = {
  timeZone: string
  initial?: RecurringTransaction | null
  pending: boolean
  error: string | null
  onClose: () => void
  onSubmit: (body: CreateRecurringBody | UpdateRecurringBody) => void
}

const TYPES: { id: RecurringTransactionType; label: string }[] = [
  { id: "EXPENSE", label: "Expense" },
  { id: "INCOME", label: "Income" },
  { id: "TRANSFER", label: "Transfer" },
]

const FREQUENCIES: { id: RecurringFrequency; label: string }[] = [
  { id: "DAILY", label: "Daily" },
  { id: "WEEKLY", label: "Weekly" },
  { id: "MONTHLY", label: "Monthly" },
  { id: "YEARLY", label: "Yearly" },
]

const fieldClass =
  "w-full rounded-xl px-4 py-3 border text-sm outline-none field focus:border-primary transition-colors"

function labelClass() {
  return "block text-xs font-medium text-muted mb-1.5"
}

const RecurringForm: FC<Props> = ({ timeZone, initial, pending, error, onClose, onSubmit }) => {
  const { categories } = useCategories()
  const [type, setType] = useState<RecurringTransactionType>(initial?.type ?? "EXPENSE")
  const [amount, setAmount] = useState(initial?.amount ?? "")
  const [merchant, setMerchant] = useState(initial?.merchant ?? "")
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? "")
  const [description, setDescription] = useState(initial?.description ?? "")
  const [frequency, setFrequency] = useState<RecurringFrequency>(initial?.frequency ?? "MONTHLY")
  const [startDate, setStartDate] = useState(initial ? isoToDateInput(initial.startDate, timeZone) : "")
  const [nextRunDate, setNextRunDate] = useState(initial ? isoToDateInput(initial.nextRunDate, timeZone) : "")
  const [endDate, setEndDate] = useState(initial?.endDate ? isoToDateInput(initial.endDate, timeZone) : "")
  const [isActive, setIsActive] = useState(initial?.isActive ?? true)
  const [formError, setFormError] = useState<string | null>(null)
  const submitting = useRef(false)

  const categoryOptions = mergeCategory(categories, initial)

  function submit() {
    if (submitting.current || pending) return
    const trimmedAmount = amount.trim()
    if (!trimmedAmount || !isPositiveDecimal(trimmedAmount)) {
      setFormError("Amount must be greater than zero.")
      return
    }
    if (!startDate || !nextRunDate) {
      setFormError("Choose a start date and a next run date.")
      return
    }

    const next: CreateRecurringBody = {
      type,
      amount: trimmedAmount,
      currency: "INR",
      merchant: merchant.trim() || null,
      categoryId: categoryId || null,
      description: description.trim() || null,
      frequency,
      nextRunDate: dateInputToIso(nextRunDate),
      startDate: dateInputToIso(startDate),
      endDate: endDate ? dateInputToIso(endDate) : null,
      isActive,
    }

    setFormError(null)
    onSubmit(initial ? changedFields(initial, next, timeZone) : next)
  }

  return (
    <Modal onClose={onClose} labelledBy="recurring-form-title" dismissible={!pending}>
        <div className="flex items-center justify-between mb-6">
          <h3 id="recurring-form-title" className="font-bold text-foreground" style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-lg)" }}>
            {initial ? "Edit recurring" : "Add recurring"}
          </h3>
          <button type="button" disabled={pending} onClick={onClose} className="p-2 rounded-xl text-subtle hover:bg-background disabled:opacity-40" aria-label="Close">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <fieldset disabled={pending} className="flex flex-col gap-4 min-w-0">
          <div className="flex gap-2">
            {TYPES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setType(item.id)}
                className="flex-1 py-2 rounded-xl text-sm font-medium"
                style={{
                  background: type === item.id ? "var(--color-primary)" : "var(--color-background)",
                  color: type === item.id ? "var(--color-on-accent)" : "var(--color-muted)",
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div>
            <label className={labelClass()}>Amount</label>
            <div className="flex items-center gap-2 rounded-xl px-4 py-3 border field" style={{ borderColor: "var(--color-border)" }}>
              <span className="text-muted font-medium" style={{ fontSize: "var(--text-title)" }}>₹</span>
              <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0" className="flex-1 font-bold text-foreground outline-none min-w-0" style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-display)", background: "transparent" }} />
            </div>
          </div>

          <div>
            <label className={labelClass()}>Merchant</label>
            <input value={merchant} onChange={(event) => setMerchant(event.target.value)} placeholder="e.g. Rent" className={fieldClass} style={{ borderColor: "var(--color-border)" }} />
          </div>

          <div>
            <label className={labelClass()}>Category</label>
            <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className={fieldClass} style={{ borderColor: "var(--color-border)" }}>
              <option value="">None</option>
              {categoryOptions.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass()}>Description</label>
            <input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Optional" className={fieldClass} style={{ borderColor: "var(--color-border)" }} />
          </div>

          <div>
            <label className={labelClass()}>Frequency</label>
            <div className="grid grid-cols-4 gap-2">
              {FREQUENCIES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFrequency(item.id)}
                  className="py-2 rounded-xl text-xs font-medium"
                  style={{
                    background: frequency === item.id ? "var(--color-primary-soft)" : "var(--color-background)",
                    color: frequency === item.id ? "var(--color-primary)" : "var(--color-muted)",
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass()}>Start date</label>
              <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className={fieldClass} style={{ borderColor: "var(--color-border)" }} />
            </div>
            <div>
              <label className={labelClass()}>Next run date</label>
              <input type="date" value={nextRunDate} onChange={(event) => setNextRunDate(event.target.value)} className={fieldClass} style={{ borderColor: "var(--color-border)" }} />
            </div>
          </div>

          <div>
            <label className={labelClass()}>End date</label>
            <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className={fieldClass} style={{ borderColor: "var(--color-border)" }} />
          </div>

          <label className="flex items-center justify-between rounded-xl px-4 py-3" style={{ background: "var(--color-background)" }}>
            <span className="text-sm font-medium text-foreground">Active</span>
            <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
          </label>

          {(formError || error) && (
            <p className="text-xs text-danger">{formError || error}</p>
          )}

          <button type="button" disabled={pending} onClick={submit} className="btn-primary w-full py-3 rounded-xl font-semibold text-sm disabled:opacity-60">
            {pending ? "Saving…" : initial ? "Save changes" : "Add recurring"}
          </button>
        </fieldset>
    </Modal>
  )
}

function mergeCategory(categories: Category[], initial?: RecurringTransaction | null): Category[] {
  if (!initial?.category || categories.some((category) => category.id === initial.category?.id)) return categories
  return [...categories, { id: initial.category.id, name: initial.category.name, slug: "", icon: null }]
}

function changedFields(initial: RecurringTransaction, next: CreateRecurringBody, timeZone: string): UpdateRecurringBody {
  const patch: UpdateRecurringBody = {}
  if (next.type !== initial.type) patch.type = next.type
  if (next.amount !== initial.amount) patch.amount = next.amount
  if (next.merchant !== initial.merchant) patch.merchant = next.merchant
  if (next.categoryId !== initial.categoryId) patch.categoryId = next.categoryId
  if (next.description !== initial.description) patch.description = next.description
  if (next.frequency !== initial.frequency) patch.frequency = next.frequency
  if (next.startDate !== dateInputToIso(isoToDateInput(initial.startDate, timeZone))) patch.startDate = next.startDate
  if (next.nextRunDate !== dateInputToIso(isoToDateInput(initial.nextRunDate, timeZone))) patch.nextRunDate = next.nextRunDate
  const initialEnd = initial.endDate ? dateInputToIso(isoToDateInput(initial.endDate, timeZone)) : null
  if (next.endDate !== initialEnd) patch.endDate = next.endDate
  if (next.isActive !== initial.isActive) patch.isActive = next.isActive
  return patch
}

export default RecurringForm
