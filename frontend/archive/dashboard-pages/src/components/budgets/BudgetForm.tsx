import Modal from "../Modal"
import { type FC, useState } from "react"
import { isPositiveDecimal } from "../../lib/money"
import { monthBounds } from "../../lib/transactionGroups"
import type { Category } from "../../types/category"
import type { Budget } from "../../types/budget"

export type BudgetFormValues = {
  categoryId: string
  amount: string
  period: "MONTHLY"
  startDate: string
  endDate: string
}

type Props = {
  mode: "add" | "edit"
  categories: Category[]
  budget?: Budget
  pending: boolean
  error: string | null
  onClose: () => void
  onSubmit: (values: BudgetFormValues) => void
  onDelete?: () => void
}

function dateInputValue(iso: string): string {
  return iso.slice(0, 10)
}

const now = new Date()
const defaults = monthBounds(now.getUTCFullYear(), now.getUTCMonth() + 1)

const BudgetForm: FC<Props> = ({ mode, categories, budget, pending, error, onClose, onSubmit, onDelete }) => {
  const [categoryId, setCategoryId] = useState(budget?.category.id ?? categories[0]?.id ?? "")
  const [amount, setAmount] = useState(budget?.amount ?? "")
  const [startDate, setStartDate] = useState(dateInputValue(defaults.from))
  const [endDate, setEndDate] = useState(dateInputValue(defaults.to))
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [validation, setValidation] = useState<string | null>(null)

  function submit() {
    if (!categoryId) {
      setValidation("Choose a category.")
      return
    }
    if (!isPositiveDecimal(amount)) {
      setValidation("Amount must be greater than zero.")
      return
    }
    if (!startDate || !endDate) {
      setValidation("Start and end dates are required.")
      return
    }
    if (endDate <= startDate) {
      setValidation("End date must be after the start date.")
      return
    }
    setValidation(null)
    onSubmit({
      categoryId,
      amount: amount.trim(),
      period: "MONTHLY",
      startDate: new Date(`${startDate}T00:00:00.000Z`).toISOString(),
      endDate: new Date(`${endDate}T23:59:59.999Z`).toISOString(),
    })
  }

  return (
    <Modal onClose={onClose} labelledBy="budget-form-title" width="sm" dismissible={!pending}>
        <div className="flex items-center justify-between mb-6">
          <h3
            id="budget-form-title"
            className="font-bold text-foreground"
            style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-lg)", letterSpacing: "var(--tracking-display)" }}
          >
            {mode === "add" ? "Add Budget" : "Edit Budget"}
          </h3>
          <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-xl text-subtle hover:bg-background transition-colors">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">Category</label>
            {mode === "edit" && budget ? (
              <p className="text-sm font-semibold text-foreground">{budget.category.name}</p>
            ) : (
              <select
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                className="w-full rounded-xl px-4 py-3 border text-sm outline-none field focus:border-primary transition-colors"
                style={{ borderColor: "var(--color-border)" }}
              >
                {categories.length === 0 && <option value="">No categories yet</option>}
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">Budget amount</label>
            <div className="flex items-center gap-2 rounded-xl px-4 py-3 border field focus-within:border-primary transition-colors" style={{ borderColor: "var(--color-border)" }}>
              <span className="text-muted font-medium" style={{ fontFamily: "var(--font-display)" }}>₹</span>
              <input
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="5000"
                className="flex-1 text-lg font-bold text-foreground outline-none"
                style={{ fontFamily: "var(--font-display)", background: "transparent" }}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">Period</label>
            <select
              value="MONTHLY"
              disabled
              className="w-full rounded-xl px-4 py-3 border text-sm"
              style={{ borderColor: "var(--color-border)", background: "var(--color-background)" }}
            >
              <option value="MONTHLY">Monthly</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">Start date</label>
              <input
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                className="w-full rounded-xl px-3 py-3 border text-sm outline-none field focus:border-primary"
                style={{ borderColor: "var(--color-border)" }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">End date</label>
              <input
                type="date"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                className="w-full rounded-xl px-3 py-3 border text-sm outline-none field focus:border-primary"
                style={{ borderColor: "var(--color-border)" }}
              />
            </div>
          </div>

          {(validation || error) && (
            <p className="text-xs text-danger">{validation || error}</p>
          )}

          <button
            type="button"
            disabled={pending}
            onClick={submit}
            className="btn-primary w-full py-3 rounded-xl font-semibold text-sm mt-1 transition-colors disabled:opacity-60"
          >
            {pending ? "Saving…" : mode === "add" ? "Save Budget" : "Save changes"}
          </button>

          {mode === "edit" && onDelete && (
            confirmDelete ? (
              <button
                type="button"
                disabled={pending}
                onClick={onDelete}
                className="w-full py-3 rounded-xl text-sm font-semibold disabled:opacity-60"
                style={{ background: "var(--color-danger-soft)", color: "var(--color-danger)" }}
              >
                {pending ? "Deleting…" : "Confirm delete"}
              </button>
            ) : (
              <button
                type="button"
                disabled={pending}
                onClick={() => setConfirmDelete(true)}
                className="w-full py-3 rounded-xl text-sm font-semibold disabled:opacity-60"
                style={{ background: "var(--color-danger-soft)", color: "var(--color-danger)" }}
              >
                Delete budget
              </button>
            )
          )}
        </div>
    </Modal>
  )
}

export default BudgetForm
