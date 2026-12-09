import { type FC, useState } from "react"
import ProgressFill from "../components/ProgressFill"
import { useToast } from "../components/Toast"
import { BudgetsSkeleton } from "../components/Skeleton"
import EmptyState from "../components/EmptyState"
import { createBudget, deleteBudget, updateBudget } from "../api/budgets"
import BudgetForm, { type BudgetFormValues } from "../components/budgets/BudgetForm"
import { useBudgets } from "../hooks/useBudgets"
import { ApiError } from "../lib/apiClient"
import { formatInr, formatPercent } from "../lib/formatInr"
import { budgetBarColor } from "../lib/theme"
import { decimalMagnitude, sumDecimals } from "../lib/money"
import { categoryIcon } from "../lib/transactionDisplay"
import type { Budget } from "../types/budget"

const MONTHS = ["September 2026", "August 2026", "July 2026", "June 2026"]

const BudgetsPage: FC = () => {
  const { budgets, categories, isLoading, error, reload } = useBudgets()
  const [month, setMonth] = useState(MONTHS[0])
  const [showAdd, setShowAdd] = useState(false)
  const [editing, setEditing] = useState<Budget | null>(null)
  const [pending, setPending] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const overBudget = budgets.filter((budget) => budget.isOverBudget)
  const onTrack = budgets.filter((budget) => !budget.isOverBudget)
  const totalSpent = sumDecimals(budgets.map((budget) => budget.spent))
  const totalBudget = sumDecimals(budgets.map((budget) => budget.amount))
  const totalRemaining = sumDecimals(budgets.map((budget) => budget.remaining))

  const toast = useToast()

  async function handleCreate(values: BudgetFormValues) {
    setPending(true)
    setFormError(null)
    try {
      await createBudget({
        categoryId: values.categoryId,
        amount: values.amount,
        currency: "INR",
        period: "MONTHLY",
        startDate: values.startDate,
        endDate: values.endDate,
      })
      setShowAdd(false)
      reload()
      toast.show("Budget created")
    } catch (caught: unknown) {
      setFormError(caught instanceof ApiError ? caught.message : "Couldn’t create this budget.")
    } finally {
      setPending(false)
    }
  }

  async function handleUpdate(values: BudgetFormValues) {
    if (!editing) return
    setPending(true)
    setFormError(null)
    try {
      await updateBudget(editing.id, {
        amount: values.amount,
        startDate: values.startDate,
        endDate: values.endDate,
      })
      setEditing(null)
      reload()
      toast.show("Budget saved")
    } catch (caught: unknown) {
      setFormError(caught instanceof ApiError ? caught.message : "Couldn’t update this budget.")
    } finally {
      setPending(false)
    }
  }

  async function handleDelete() {
    if (!editing) return
    setPending(true)
    setFormError(null)
    try {
      await deleteBudget(editing.id)
      setEditing(null)
      reload()
      toast.show("Budget deleted")
    } catch (caught: unknown) {
      setFormError(caught instanceof ApiError ? caught.message : "Couldn’t delete this budget.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col gap-6 p-6" style={{ maxWidth: "800px" }}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex gap-2 flex-wrap">
          {MONTHS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setMonth(item)}
              className="rounded-xl text-xs font-medium transition-all"
              style={{
                padding: "7px 16px",
                background: item === month ? "var(--color-primary-soft)" : "var(--color-surface)",
                color: item === month ? "var(--color-primary)" : "var(--color-muted)",
                border: `1px solid ${item === month ? "var(--color-primary)" : "var(--color-border)"}`,
              }}
            >
              {item.split(" ")[0]}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => { setFormError(null); setShowAdd(true) }}
          className="btn-primary flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          Add Budget
        </button>
      </div>

      {isLoading && <BudgetsSkeleton />}

      {!isLoading && error && (
        <div className="rounded-2xl p-6" style={{ background: "var(--color-surface)", border: "1px solid var(--color-border)" }}>
          <p className="text-sm font-medium text-muted">Couldn’t load budgets.</p>
          <p className="text-xs text-subtle mt-1">{error}</p>
          <button
            type="button"
            onClick={reload}
            className="btn-primary mt-4 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      {!isLoading && !error && budgets.length > 0 && (
        <>
          <div className="rounded-2xl p-6" style={{ background: "var(--color-surface)", border: "1px solid var(--color-border)", boxShadow: "var(--shadow-card)" }}>
            <div className="flex items-start justify-between mb-4 gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted mb-1" style={{ letterSpacing: "var(--tracking-label)" }}>
                  Total Budget — {month}
                </p>
                <p className="font-bold text-foreground" style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-display)", letterSpacing: "var(--tracking-display)" }}>
                  {formatInr(totalSpent)}
                  <span className="text-base font-medium text-subtle ml-2">/ {formatInr(totalBudget)}</span>
                </p>
              </div>
              <div className="flex gap-3">
                <div className="px-3 py-2 rounded-xl text-center" style={{ background: "var(--color-olive-soft)", border: "1px solid var(--color-border)" }}>
                  <p className="text-lg font-bold text-income" style={{ fontFamily: "var(--font-display)" }}>{onTrack.length}</p>
                  <p className="text-xs text-income">On Track</p>
                </div>
                {overBudget.length > 0 && (
                  <div className="px-3 py-2 rounded-xl text-center" style={{ background: "var(--color-danger-soft)", border: "1px solid var(--color-border)" }}>
                    <p className="text-lg font-bold text-danger" style={{ fontFamily: "var(--font-display)" }}>{overBudget.length}</p>
                    <p className="text-xs text-danger">Over Budget</p>
                  </div>
                )}
              </div>
            </div>
            <p className="text-xs text-muted">
              {formatInr(decimalMagnitude(totalRemaining))} {totalRemaining.trim().startsWith("-") ? "over budget" : "remaining"}
            </p>
          </div>

          {overBudget.length > 0 && (
            <div className="rounded-2xl px-5 py-4 flex items-start gap-3" style={{ background: "var(--color-danger-soft)", border: "1px solid var(--color-border)" }}>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="var(--color-danger)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="shrink-0 mt-0.5"
              >
                <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
              <div>
                <p className="text-sm font-semibold text-danger mb-0.5" style={{ fontFamily: "var(--font-display)" }}>
                  {overBudget.length} categor{overBudget.length > 1 ? "ies" : "y"} over budget
                </p>
                <p className="text-xs text-danger">
                  {overBudget.map((budget) => budget.category.name).join(", ")}. Raise the limit or cut back for the rest of the month.
                </p>
              </div>
            </div>
          )}
        </>
      )}

      {!isLoading && !error && (
        <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))" }}>
          {budgets.length === 0 && (
            <EmptyState
              title="Create your first budget"
              description="Set a monthly limit for rent, food, bills, and everything else you track."
              action="New budget"
              onAction={() => { setFormError(null); setShowAdd(true) }}
            />
          )}

          {budgets.map((budget) => {
            const width = Math.min(Math.max(budget.percentage, 0), 100)
            return (
              <div
                key={budget.id}
                className="rounded-2xl p-5"
                style={{
                  background: "var(--color-surface)",
                  border: `1px solid ${budget.isOverBudget ? "var(--color-border)" : "var(--color-border)"}`,
                  boxShadow: "var(--shadow-card)",
                }}
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-lg"
                      style={{ background: budget.isOverBudget ? "var(--color-danger-soft)" : "var(--color-background)" }}
                    >
                      {categoryIcon(budget.category.name)}
                    </div>
                    <div>
                      <p className="font-semibold text-foreground" style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-sm)" }}>
                        {budget.category.name}
                      </p>
                      {budget.isOverBudget ? (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ background: "var(--color-danger-soft)", color: "var(--color-danger)" }}>
                          {formatInr(decimalMagnitude(budget.remaining))} over budget
                        </span>
                      ) : (
                        <p className="text-xs text-subtle">
                          {formatInr(budget.remaining)} remaining
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setFormError(null); setEditing(budget) }}
                    className="p-1.5 rounded-lg text-subtle hover:text-muted hover:bg-background transition-colors"
                    aria-label={`Edit ${budget.category.name} budget`}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" />
                    </svg>
                  </button>
                </div>

                <div className="flex items-end justify-between mb-2">
                  <span
                    className="font-bold"
                    style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title)", letterSpacing: "var(--tracking-display)", color: budget.isOverBudget ? "var(--color-danger)" : "var(--color-foreground)" }}
                  >
                    {formatInr(budget.spent)}
                  </span>
                  <span className="text-sm text-subtle">
                    / {formatInr(budget.amount)}
                  </span>
                </div>

                <div className="w-full rounded-full overflow-hidden" style={{ height: "8px", background: "var(--color-background)" }}>
                  <ProgressFill percent={width} color={budgetBarColor(budget.percentage, budget.isOverBudget)} />
                </div>

                <div className="flex items-center justify-between mt-2">
                  <span className="text-xs" style={{ color: budget.isOverBudget ? "var(--color-danger)" : "var(--color-subtle)" }}>
                    {formatPercent(budget.percentage)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => { setFormError(null); setEditing(budget) }}
                    className="text-xs font-medium text-primary hover:text-primary-dark transition-colors"
                  >
                    Edit limit →
                  </button>
                </div>
              </div>
            )
          })}

          {budgets.length > 0 && (
            <button
              type="button"
              onClick={() => { setFormError(null); setShowAdd(true) }}
              className="rounded-2xl p-5 flex flex-col items-center justify-center gap-3 transition-all hover:border-primary hover:bg-primary-soft group"
              style={{ border: "2px dashed var(--color-border)", background: "var(--color-background)", minHeight: "160px" }}
            >
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: "var(--color-background)" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--color-subtle)" strokeWidth="2.5">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
              </div>
              <div className="text-center">
                <p className="text-sm font-semibold text-muted" style={{ fontFamily: "var(--font-display)" }}>
                  Add Category Budget
                </p>
                <p className="text-xs text-subtle mt-0.5">
                  Set a monthly limit for another category
                </p>
              </div>
            </button>
          )}
        </div>
      )}

      {showAdd && (
        <BudgetForm
          mode="add"
          categories={categories}
          pending={pending}
          error={formError}
          onClose={() => { if (!pending) setShowAdd(false) }}
          onSubmit={(values) => void handleCreate(values)}
        />
      )}

      {editing && (
        <BudgetForm
          mode="edit"
          categories={categories}
          budget={editing}
          pending={pending}
          error={formError}
          onClose={() => { if (!pending) setEditing(null) }}
          onSubmit={(values) => void handleUpdate(values)}
          onDelete={() => void handleDelete()}
        />
      )}
    </div>
  )
}

export default BudgetsPage
