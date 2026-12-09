import { type FC, useEffect, useState } from "react"
import ProgressFill from "../components/ProgressFill"
import { useToast } from "../components/Toast"
import { CardListSkeleton } from "../components/Skeleton"
import Modal from "../components/Modal"
import {
  addContribution,
  createGoal,
  deleteGoal,
  getGoal,
  listContributions,
  updateGoal,
} from "../api/goals"
import EmptyState from "../components/EmptyState"
import { useGoals } from "../hooks/useGoals"
import { formatInr, formatPercent, formatTransactionDate } from "../lib/formatInr"
import type { Goal, GoalContribution, GoalStatus } from "../types/goal"

const COLORS = [
  "var(--color-warning)",
  "var(--color-primary)",
  "var(--color-transfer)",
  "var(--color-ai)",
  "var(--color-expense)",
]

const AMOUNT = /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/

function isPositiveAmount(value: string): boolean {
  const text = value.trim()
  return AMOUNT.test(text) && text !== "0" && text !== "0.0" && text !== "0.00"
}

function formatTargetMonth(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" })
}

const GoalCard: FC<{ goal: Goal; color: string; onEdit: (goal: Goal) => void }> = ({
  goal,
  color,
  onEdit,
}) => {
  const isComplete = goal.progressPercentage >= 100

  return (
    <div
      className='rounded-2xl p-5 transition-all hover:shadow-md group'
      style={{
        background: "var(--color-surface)",
        border: "1px solid var(--color-border)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div className='flex items-start justify-between mb-4'>
        <div className='flex items-center gap-3'>
          <span
            aria-hidden='true'
            className='font-bold text-foreground'
            style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-lg)", lineHeight: 1 }}
          >
            {goal.name.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <p
              className='font-bold text-foreground'
              style={{
                fontFamily: "var(--font-display)",
                fontSize: "var(--text-base)",
                letterSpacing: "var(--tracking-display)",
              }}
            >
              {goal.name}
            </p>
            <p className='text-xs text-subtle mt-0.5'>
              {goal.targetDate ? `Target: ${formatTargetMonth(goal.targetDate)}` : "No target date"}
              {goal.status !== "ACTIVE" ? ` · ${goal.status === "COMPLETED" ? "Completed" : "Archived"}` : ""}
            </p>
          </div>
        </div>

        <div className='flex items-start gap-3'>
          <div className='text-right'>
            <p
              className='font-bold text-foreground'
              style={{
                fontFamily: "var(--font-display)",
                fontSize: "var(--text-lg)",
                letterSpacing: "var(--tracking-display)",
                whiteSpace: "nowrap",
              }}
            >
              {formatInr(goal.contributedAmount)}{" "}
              <span className='text-subtle font-medium'>/</span>{" "}
              <span className='text-muted font-semibold' style={{ fontSize: "var(--text-title-sm)" }}>
                {formatInr(goal.targetAmount)}
              </span>
            </p>
            <p className='text-xs text-subtle mt-0.5 text-right'>
              {formatInr(goal.remainingAmount)} remaining
            </p>
          </div>
          <button
            type='button'
            aria-label={`Edit ${goal.name}`}
            onClick={() => onEdit(goal)}
            className='p-1.5 rounded-lg text-subtle hover:text-muted hover:bg-background transition-colors opacity-0 group-hover:opacity-100'
          >
            <svg width='13' height='13' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.5'>
              <path d='M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7' />
              <path d='M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z' />
            </svg>
          </button>
        </div>
      </div>

      <div
        className='w-full rounded-full overflow-hidden'
        style={{ height: "10px", background: "var(--color-background)" }}
        role='progressbar'
        aria-valuenow={goal.progressPercentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${goal.name} progress`}
      >
        <ProgressFill
          percent={goal.progressPercentage}
          color={isComplete ? "var(--color-primary)" : color}
        />
      </div>

      <p
        className='mt-2.5 text-xs font-medium'
        style={{
          color: "var(--color-primary)",
          lineHeight: 1.5,
        }}
      >
        {formatPercent(goal.progressPercentage)}% saved
      </p>
    </div>
  )
}

const GoalsPage: FC = () => {
  const { goals, summary, isLoading, error, reload } = useGoals()
  const [showAdd, setShowAdd] = useState(false)
  const [editGoal, setEditGoal] = useState<Goal | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [form, setForm] = useState({
    name: "",
    target: "",
    deadline: "",
    status: "ACTIVE" as GoalStatus,
  })
  const [contributions, setContributions] = useState<GoalContribution[]>([])
  const [contributionAmount, setContributionAmount] = useState("")
  const [contributionNote, setContributionNote] = useState("")
  const [addingContribution, setAddingContribution] = useState(false)

  const toast = useToast()
  const trackedCount = summary.activeGoalCount + summary.completedGoalCount

  useEffect(() => {
    if (!editGoal) return
    const controller = new AbortController()
    listContributions(editGoal.id, controller.signal)
      .then((response) => setContributions(response.data))
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return
        setFormError("Couldn’t load contributions.")
      })
    return () => controller.abort()
  }, [editGoal])

  function openCreate() {
    setEditGoal(null)
    setConfirmDelete(false)
    setFormError(null)
    setForm({ name: "", target: "", deadline: "", status: "ACTIVE" })
    setShowAdd(true)
  }

  function openEdit(goal: Goal) {
    setShowAdd(false)
    setConfirmDelete(false)
    setFormError(null)
    setContributionAmount("")
    setContributionNote("")
    setContributions([])
    setForm({
      name: goal.name,
      target: goal.targetAmount,
      deadline: goal.targetDate ? goal.targetDate.slice(0, 10) : "",
      status: goal.status,
    })
    setEditGoal(goal)
  }

  function closeModal() {
    setShowAdd(false)
    setEditGoal(null)
    setConfirmDelete(false)
    setFormError(null)
  }

  async function handleSave() {
    const name = form.name.trim()
    if (!name) {
      setFormError("Enter a goal name.")
      return
    }
    if (!isPositiveAmount(form.target)) {
      setFormError("Enter an amount greater than zero, with at most 2 decimal places.")
      return
    }

    setSaving(true)
    setFormError(null)
    const targetDate = form.deadline ? form.deadline.slice(0, 10) : null

    try {
      if (editGoal) {
        await updateGoal(editGoal.id, {
          name,
          targetAmount: form.target.trim(),
          currency: "INR",
          targetDate,
          status: form.status,
        })
      } else {
        await createGoal({
          name,
          targetAmount: form.target.trim(),
          currency: "INR",
          targetDate,
        })
      }
      closeModal()
      reload()
      toast.show(editGoal ? "Goal saved" : "Goal created")
    } catch {
      setFormError(editGoal ? "Couldn’t update this goal." : "Couldn’t create this goal.")
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!editGoal) return
    setSaving(true)
    setFormError(null)
    try {
      await deleteGoal(editGoal.id)
      closeModal()
      reload()
      toast.show("Goal deleted")
    } catch {
      setFormError("Couldn’t delete this goal.")
    } finally {
      setSaving(false)
    }
  }

  async function handleAddContribution() {
    if (!editGoal) return
    if (!isPositiveAmount(contributionAmount)) {
      setFormError("Enter an amount greater than zero, with at most 2 decimal places.")
      return
    }
    setAddingContribution(true)
    setFormError(null)
    try {
      await addContribution(editGoal.id, {
        amount: contributionAmount.trim(),
        note: contributionNote.trim() || null,
      })
      setContributionAmount("")
      setContributionNote("")
      const [latest, listed] = await Promise.all([
        getGoal(editGoal.id),
        listContributions(editGoal.id),
      ])
      setEditGoal(latest.data)
      setContributions(listed.data)
      reload()
      toast.show("Contribution added")
    } catch {
      setFormError("Couldn’t add this contribution.")
    } finally {
      setAddingContribution(false)
    }
  }

  const isModalOpen = showAdd || !!editGoal

  return (
    <div className='flex flex-col gap-6 p-6' style={{ maxWidth: "720px" }}>
      <div className='grid grid-cols-3 gap-4'>
        {[
          { label: "Total Saved", value: isLoading ? "—" : formatInr(summary.totalContributedAmount), accent: "var(--color-primary)" },
          { label: "Total Target", value: isLoading ? "—" : formatInr(summary.totalTargetAmount), accent: undefined },
          {
            label: "Goals Completed",
            value: isLoading ? "—" : `${summary.completedGoalCount} / ${trackedCount}`,
            accent: summary.completedGoalCount > 0 ? "var(--color-primary)" : undefined,
          },
        ].map((item) => (
          <div
            key={item.label}
            className='rounded-2xl p-4'
            style={{
              background: "var(--color-surface)",
              border: "1px solid var(--color-border)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <p
              className='text-xs uppercase tracking-wide text-subtle mb-1.5'
              style={{ letterSpacing: "var(--tracking-label)" }}
            >
              {item.label}
            </p>
            <p
              className='font-bold text-foreground'
              style={{
                fontFamily: "var(--font-display)",
                fontSize: "var(--text-title)",
                letterSpacing: "var(--tracking-display)",
                color: item.accent || "var(--color-foreground)",
              }}
            >
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <div className='flex items-center justify-between'>
        <div>
          <h2
            className='font-bold text-foreground'
            style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-lg)", letterSpacing: "var(--tracking-display)" }}
          >
            Your Goals
          </h2>
          <p className='text-xs text-subtle mt-0.5'>
            {summary.activeGoalCount} active goal{summary.activeGoalCount === 1 ? "" : "s"}
          </p>
        </div>
        <button
          type='button'
          onClick={openCreate}
          className='btn-primary flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors'
        >
          <svg width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.5'>
            <line x1='12' y1='5' x2='12' y2='19' />
            <line x1='5' y1='12' x2='19' y2='12' />
          </svg>
          New Goal
        </button>
      </div>

      {isLoading && (
        <CardListSkeleton label='Loading goals' />
      )}

      {!isLoading && error && (
        <div className='rounded-2xl p-6 text-center bg-surface border border-border'>
          <p className='text-sm text-foreground'>
            {error}
          </p>
          <button type='button' onClick={reload} className='btn-primary mt-4 px-4 py-2 rounded-xl text-sm font-semibold'>
            Try again
          </button>
        </div>
      )}

      {!isLoading && !error && (
        <div className='flex flex-col gap-4'>
          {goals.length === 0 ? (
            <EmptyState
              title='Create your first goal'
              description='Save toward something that matters, one contribution at a time.'
              action='New goal'
              onAction={openCreate}
            />
          ) : (
            goals.map((goal, index) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                color={COLORS[index % COLORS.length] ?? COLORS[0]}
                onEdit={openEdit}
              />
            ))
          )}

          {goals.length > 0 && (
            <button
              type='button'
              onClick={openCreate}
              className='rounded-2xl p-5 flex items-center justify-center gap-3 transition-all hover:border-primary hover:bg-primary-soft group'
              style={{
                border: "2px dashed var(--color-border)",
                background: "var(--color-background)",
                minHeight: "76px",
              }}
            >
              <span className='text-sm font-semibold text-subtle group-hover:text-income transition-colors' style={{ fontFamily: "var(--font-display)" }}>
                Create goal
              </span>
            </button>
          )}
        </div>
      )}

      {isModalOpen && (
        <Modal
          onClose={closeModal}
          labelledBy='goal-modal-title'
          width='sm'
          dismissible={!saving}
        >
            <div className='flex items-center justify-between mb-5'>
              <h3 id='goal-modal-title' className='font-bold text-foreground' style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-lg)", letterSpacing: "var(--tracking-display)" }}>
                {editGoal ? "Edit Goal" : "New Goal"}
              </h3>
              <button type='button' aria-label='Close' onClick={closeModal} className='p-2 rounded-xl text-subtle hover:bg-background transition-colors'>
                <svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.5'>
                  <line x1='18' y1='6' x2='6' y2='18' />
                  <line x1='6' y1='6' x2='18' y2='18' />
                </svg>
              </button>
            </div>

            {editGoal && (
              <p className='text-sm text-muted mb-4'>
                {formatInr(editGoal.contributedAmount)} saved · {formatInr(editGoal.remainingAmount)} remaining · {formatPercent(editGoal.progressPercentage)}%
              </p>
            )}

            <div className='flex flex-col gap-3.5'>
              <label className='block text-xs font-medium text-muted'>
                Goal Name
                <input
                  type='text'
                  placeholder='e.g. Europe Trip, New Car'
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  className='w-full rounded-xl px-4 py-3 border text-sm outline-none field focus:border-primary transition-colors mt-1.5'
                  style={{ borderColor: "var(--color-border)" }}
                />
              </label>

              <label className='block text-xs font-medium text-muted'>
                Target Amount (₹)
                <input
                  type='text'
                  inputMode='decimal'
                  placeholder='100000'
                  value={form.target}
                  onChange={(event) => setForm((current) => ({ ...current, target: event.target.value }))}
                  className='w-full rounded-xl px-4 py-3 border text-sm outline-none field focus:border-primary transition-colors mt-1.5'
                  style={{ borderColor: "var(--color-border)" }}
                />
              </label>

              <label className='block text-xs font-medium text-muted'>
                Target Date
                <input
                  type='date'
                  value={form.deadline}
                  onChange={(event) => setForm((current) => ({ ...current, deadline: event.target.value }))}
                  className='w-full rounded-xl px-4 py-3 border text-sm outline-none field focus:border-primary transition-colors mt-1.5'
                  style={{ borderColor: "var(--color-border)" }}
                />
              </label>

              {editGoal && (
                <label className='block text-xs font-medium text-muted'>
                  Status
                  <select
                    value={form.status}
                    onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as GoalStatus }))}
                    className='w-full rounded-xl px-4 py-3 border text-sm outline-none field focus:border-primary transition-colors mt-1.5'
                    style={{ borderColor: "var(--color-border)" }}
                  >
                    <option value='ACTIVE'>Active</option>
                    <option value='COMPLETED'>Completed</option>
                    <option value='ARCHIVED'>Archived</option>
                  </select>
                </label>
              )}

              {formError && <p className='text-xs text-danger'>{formError}</p>}

              <button
                type='button'
                disabled={saving}
                onClick={() => void handleSave()}
                className='btn-primary w-full py-3 rounded-xl font-semibold text-sm mt-1 transition-colors disabled:opacity-60'
              >
                {saving ? "Saving…" : editGoal ? "Update Goal" : "Save Goal"}
              </button>

              {editGoal && !confirmDelete && (
                <button
                  type='button'
                  onClick={() => setConfirmDelete(true)}
                  className='text-sm font-medium text-danger'
                >
                  Delete goal
                </button>
              )}

              {editGoal && confirmDelete && (
                <div className='rounded-xl p-3' style={{ background: "var(--color-background)" }}>
                  <p className='text-sm font-semibold text-foreground'>Delete goal?</p>
                  <p className='text-xs text-muted mt-1'>This goal and its contributions will be removed.</p>
                  <div className='flex gap-2 mt-3'>
                    <button type='button' onClick={() => setConfirmDelete(false)} className='flex-1 py-2 rounded-xl text-sm'>
                      Cancel
                    </button>
                    <button
                      type='button'
                      disabled={saving}
                      onClick={() => void handleDelete()}
                      className='flex-1 py-2 rounded-xl text-sm font-semibold text-on-accent disabled:opacity-60'
                      style={{ background: "var(--color-danger)" }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </div>

            {editGoal && (
              <div className='mt-6 pt-5' style={{ borderTop: "1px solid var(--color-border)" }}>
                <h4 className='font-bold text-foreground mb-3' style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-title-sm)" }}>
                  Contributions
                </h4>
                {contributions.length === 0 ? (
                  <p className='text-xs text-subtle mb-3'>No contributions yet.</p>
                ) : (
                  <ul className='flex flex-col gap-2 mb-3'>
                    {contributions.map((item) => (
                      <li key={item.id} className='text-sm text-foreground'>
                        <span className='font-semibold'>{formatInr(item.amount)}</span>
                        <span className='text-subtle'> · {formatTransactionDate(item.contributionDate)}</span>
                        {item.note ? <span className='block text-xs text-muted'>{item.note}</span> : null}
                      </li>
                    ))}
                  </ul>
                )}
                <p className='text-xs font-medium text-muted mb-2'>Add contribution</p>
                <input
                  type='text'
                  inputMode='decimal'
                  aria-label='Contribution amount'
                  placeholder='10000'
                  value={contributionAmount}
                  onChange={(event) => setContributionAmount(event.target.value)}
                  className='w-full rounded-xl px-4 py-3 border text-sm outline-none field mb-2'
                  style={{ borderColor: "var(--color-border)" }}
                />
                <input
                  type='text'
                  aria-label='Contribution note'
                  placeholder='September savings'
                  value={contributionNote}
                  onChange={(event) => setContributionNote(event.target.value)}
                  className='w-full rounded-xl px-4 py-3 border text-sm outline-none field mb-2'
                  style={{ borderColor: "var(--color-border)" }}
                />
                <button
                  type='button'
                  disabled={addingContribution}
                  onClick={() => void handleAddContribution()}
                  className='btn-primary w-full py-2.5 rounded-xl text-sm font-semibold disabled:opacity-60'
                >
                  {addingContribution ? "Adding…" : "Add contribution"}
                </button>
              </div>
            )}
        </Modal>
      )}
    </div>
  )
}

export default GoalsPage
