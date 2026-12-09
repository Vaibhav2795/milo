import Modal from "../Modal"
import { type FC, useRef, useState } from "react"
import { createTransaction } from "../../api/transactions"
import { useCategories } from "../../hooks/useCategories"
import { ApiError } from "../../lib/apiClient"
import { isPositiveDecimal } from "../../lib/money"
import type { TransactionType } from "../../types/dashboard"
import type { CreateTransactionBody } from "../../types/transaction"

type Props = {
  onClose: () => void
  onCreated: () => void
}

const TYPES: { id: TransactionType; label: string }[] = [
  { id: "EXPENSE", label: "Expense" },
  { id: "INCOME", label: "Income" },
  { id: "TRANSFER", label: "Transfer" },
]

function todayInput(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function toIsoDate(value: string): string {
  return new Date(`${value}T12:00:00.000Z`).toISOString()
}

const AddTransactionForm: FC<Props> = ({ onClose, onCreated }) => {
  const [type, setType] = useState<TransactionType>("EXPENSE")
  const [amount, setAmount] = useState("")
  const [merchant, setMerchant] = useState("")
  const [description, setDescription] = useState("")
  const [categoryId, setCategoryId] = useState("")
  const [date, setDate] = useState(todayInput)
  const { categories } = useCategories()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const submitting = useRef(false)

  async function submit() {
    if (submitting.current) return
    const trimmedAmount = amount.trim()
    if (!trimmedAmount) {
      setError("Enter an amount.")
      return
    }
    if (!isPositiveDecimal(trimmedAmount)) {
      setError("Amount must be greater than zero.")
      return
    }
    if (!date) {
      setError("Choose a date.")
      return
    }

    const body: CreateTransactionBody = {
      type,
      amount: trimmedAmount,
      currency: "INR",
      merchant: merchant.trim() || null,
      categoryId: categoryId || null,
      description: description.trim() || null,
      transactionDate: toIsoDate(date),
      source: "WEB",
      sourceMessageId: null,
      rawInput: null,
    }

    submitting.current = true
    setPending(true)
    setError(null)
    try {
      await createTransaction(body)
      onCreated()
    } catch (caught: unknown) {
      if (caught instanceof ApiError && caught.message === "Couldn’t reach the server.") {
        setError("Couldn’t reach the server. Check your connection and try again.")
      } else {
        setError("Couldn’t add this transaction. Check the details and try again.")
      }
      submitting.current = false
      setPending(false)
    }
  }

  return (
    <Modal onClose={onClose} labelledBy="add-transaction-title" dismissible={!pending}>
        <div className="flex items-center justify-between mb-6">
          <h3
            id="add-transaction-title"
            className="font-bold text-foreground"
            style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-lg)", letterSpacing: "var(--tracking-display)" }}
          >
            Add Transaction
          </h3>
          <button
            type="button"
            disabled={pending}
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-xl text-subtle hover:bg-background transition-colors disabled:opacity-40"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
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
                className="flex-1 py-2 rounded-xl text-sm font-medium transition-all"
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
            <label className="block text-xs font-medium text-muted mb-1.5">Amount</label>
            <div
              className="flex items-center gap-2 rounded-xl px-4 py-3 border field focus-within:border-primary transition-colors"
              style={{ borderColor: "var(--color-border)" }}
            >
              <span className="text-muted font-medium" style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title)" }}>₹</span>
              <input
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0"
                className="flex-1 font-bold text-foreground outline-none min-w-0"
                style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-display)", background: "transparent" }}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">Merchant</label>
            <input
              value={merchant}
              onChange={(event) => setMerchant(event.target.value)}
              placeholder="e.g. Swiggy"
              className="w-full rounded-xl px-4 py-3 border text-sm outline-none field focus:border-primary transition-colors"
              style={{ borderColor: "var(--color-border)" }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">Category</label>
              <select
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                className="w-full rounded-xl px-4 py-3 border text-sm outline-none field focus:border-primary transition-colors"
                style={{ borderColor: "var(--color-border)" }}
              >
                <option value="">None</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">Date</label>
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="w-full rounded-xl px-4 py-3 border text-sm outline-none field focus:border-primary transition-colors"
                style={{ borderColor: "var(--color-border)" }}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">Description</label>
            <input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Optional"
              className="w-full rounded-xl px-4 py-3 border text-sm outline-none field focus:border-primary transition-colors"
              style={{ borderColor: "var(--color-border)" }}
            />
          </div>

          {error && (
            <p className="text-xs text-danger">{error}</p>
          )}

          <button
            type="button"
            disabled={pending}
            onClick={() => void submit()}
            className="btn-primary w-full py-3 rounded-xl font-semibold text-sm mt-1 transition-colors disabled:opacity-60"
          >
            {pending ? "Adding…" : "Add Transaction"}
          </button>
        </fieldset>
    </Modal>
  )
}

export default AddTransactionForm
