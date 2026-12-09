import { useCallback, useRef, useState, type FC } from "react"
import { useToast } from "../components/Toast"
import { CardListSkeleton } from "../components/Skeleton"
import EmptyState from "../components/EmptyState"
import Modal from "../components/Modal"
import RecurringForm from "../components/recurring/RecurringForm"
import {
  createRecurringTransaction,
  deleteRecurringTransaction,
  updateRecurringTransaction,
} from "../api/recurring"
import { useCategories } from "../hooks/useCategories"
import { usePreferences } from "../hooks/usePreferences"
import { useRecurringTransactions } from "../hooks/useRecurringTransactions"
import { ApiError } from "../lib/apiClient"
import { formatInr } from "../lib/formatInr"
import { formatScheduleDate } from "../lib/scheduleDate"
import { transactionTypeStyle } from "../lib/transactionDisplay"
import { useDismissOnOutside } from "../lib/useDismissOnOutside"
import type {
  CreateRecurringBody,
  RecurringFilter,
  RecurringFrequency,
  RecurringTransaction,
  UpdateRecurringBody,
} from "../types/recurring"

const FILTERS: { id: RecurringFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "paused", label: "Paused" },
]

const FREQUENCY_LABEL: Record<RecurringFrequency, string> = {
  DAILY: "Daily",
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
  YEARLY: "Yearly",
}

const RecurringPage: FC = () => {
  const [filter, setFilter] = useState<RecurringFilter>("all")
  const { records, isLoading, error, reload } = useRecurringTransactions(filter)
  const { categories } = useCategories()
  const { preferences } = usePreferences()
  const timeZone = preferences?.timezone || "Asia/Kolkata"
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<RecurringTransaction | null>(null)
  const [deleting, setDeleting] = useState<RecurringTransaction | null>(null)
  const [pending, setPending] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const toast = useToast()

  async function save(body: CreateRecurringBody | UpdateRecurringBody) {
    setPending(true)
    setActionError(null)
    try {
      if (editing) {
        if (Object.keys(body).length > 0)
          await updateRecurringTransaction(editing.id, body)
        setEditing(null)
        toast.show("Schedule saved")
      } else {
        await createRecurringTransaction(body as CreateRecurringBody)
        setAdding(false)
        toast.show("Schedule added")
      }
      reload()
    } catch (caught: unknown) {
      setActionError(
        friendlyError(
          caught,
          editing
            ? "Couldn’t save this schedule."
            : "Couldn’t add this schedule.",
        ),
      )
    } finally {
      setPending(false)
    }
  }

  async function setActive(record: RecurringTransaction, isActive: boolean) {
    setPending(true)
    setActionError(null)
    try {
      await updateRecurringTransaction(record.id, { isActive })
      reload()
      toast.show(isActive ? "Schedule resumed" : "Schedule paused")
    } catch (caught: unknown) {
      setActionError(
        friendlyError(
          caught,
          isActive
            ? "Couldn’t resume this schedule."
            : "Couldn’t pause this schedule.",
        ),
      )
    } finally {
      setPending(false)
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    setPending(true)
    setActionError(null)
    try {
      await deleteRecurringTransaction(deleting.id)
      setDeleting(null)
      setEditing(null)
      reload()
      toast.show("Schedule deleted")
    } catch (caught: unknown) {
      setActionError(friendlyError(caught, "Couldn’t delete this schedule."))
    } finally {
      setPending(false)
    }
  }

  return (
    <div className='p-4 sm:p-6 max-w-3xl mx-auto flex flex-col gap-4'>
      <div className='flex items-start justify-between gap-3'>
        <div>
          <h2
            className='font-semibold text-foreground'
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "var(--text-lg)",
              letterSpacing: "var(--tracking-display)",
            }}
          >
            Recurring Transactions
          </h2>
          <p
            className='text-sm text-muted mt-1'
          >
            Keep track of your regular payments and income.
          </p>
        </div>
        <button
          type='button'
          onClick={() => {
            setActionError(null)
            setAdding(true)
          }}
          className='btn-primary shrink-0 px-4 py-2 rounded-xl text-sm font-semibold'
        >
          + Add recurring
        </button>
      </div>

      <div className='flex gap-2' role='tablist'>
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type='button'
            role='tab'
            aria-selected={filter === item.id}
            onClick={() => setFilter(item.id)}
            className='px-3 py-1.5 rounded-full text-sm font-medium'
            style={{
              background:
                filter === item.id
                  ? "var(--color-primary-soft)"
                  : "transparent",
              color:
                filter === item.id
                  ? "var(--color-primary)"
                  : "var(--color-muted)",
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {actionError && !adding && !editing && (
        <p className='text-sm text-danger'>{actionError}</p>
      )}

      {isLoading && (
        <CardListSkeleton
          label='Loading recurring transactions'
          className='flex flex-col gap-3'
        />
      )}

      {!isLoading && error && (
        <div
          className='rounded-2xl p-6 text-center'
          style={{
            background: "var(--color-surface)",
            border: "1px solid var(--color-border)",
          }}
        >
          <p className='text-sm text-foreground'>
            Couldn’t load recurring transactions.
          </p>
          <button
            type='button'
            onClick={reload}
            className='btn-primary mt-4 px-4 py-2 rounded-xl text-sm font-semibold'
          >
            Try again
          </button>
        </div>
      )}

      {!isLoading && !error && records.length === 0 && (
        <EmptyState
          title="Create your first recurring"
          description="Keep track of recurring expenses and income like Netflix, rent, salary, and EMIs."
          action="New recurring"
          onAction={() => setAdding(true)}
        />
      )}

      {!isLoading &&
        !error &&
        records.map((record) => (
          <RecurringCard
            key={record.id}
            record={record}
            timeZone={timeZone}
            icon={
              categories.find((category) => category.id === record.categoryId)
                ?.icon
            }
            onOpen={() => {
              setActionError(null)
              setEditing(record)
            }}
            onToggleActive={() => void setActive(record, !record.isActive)}
            onDelete={() => {
              setActionError(null)
              setDeleting(record)
            }}
          />
        ))}

      {(adding || editing) && (
        <RecurringForm
          timeZone={timeZone}
          initial={editing}
          pending={pending}
          error={actionError}
          onClose={() => {
            if (!pending) {
              setAdding(false)
              setEditing(null)
              setActionError(null)
            }
          }}
          onSubmit={(body) => void save(body)}
        />
      )}

      {deleting && (
        <Modal
          onClose={() => setDeleting(null)}
          labelledBy='delete-recurring-title'
          width='sm'
          dismissible={!pending}
        >
            <h3
              id='delete-recurring-title'
              className='font-bold text-foreground'
              style={{
                fontFamily: "var(--font-display)",
                fontSize: "var(--text-lg)",
              }}
            >
              Delete recurring transaction?
            </h3>
            <p className='text-sm text-muted mt-2'>
              Your schedule will be permanently removed.
            </p>
            {actionError && (
              <p className='text-xs text-danger mt-3'>{actionError}</p>
            )}
            <div className='flex gap-2 mt-5'>
              <button
                type='button'
                disabled={pending}
                onClick={() => setDeleting(null)}
                className='flex-1 py-2.5 rounded-xl text-sm font-medium'
                style={{
                  background: "var(--color-background)",
                  color: "var(--color-foreground)",
                }}
              >
                Cancel
              </button>
              <button
                type='button'
                disabled={pending}
                onClick={() => void confirmDelete()}
                className='flex-1 py-2.5 rounded-xl text-sm font-semibold text-on-accent disabled:opacity-60'
                style={{ background: "var(--color-danger)" }}
              >
                {pending ? "Deleting…" : "Delete"}
              </button>
            </div>
        </Modal>
      )}
    </div>
  )
}

function RecurringCard({
  record,
  timeZone,
  icon,
  onOpen,
  onToggleActive,
  onDelete,
}: {
  record: RecurringTransaction
  timeZone: string
  icon?: string | null
  onOpen: () => void
  onToggleActive: () => void
  onDelete: () => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  useDismissOnOutside(menuOpen, menuRef, closeMenu)
  const tone = record.isActive
    ? transactionTypeStyle[record.type].color
    : "var(--color-subtle)"
  const mark = icon || "💳"

  return (
    <article
      className='rounded-2xl p-4'
      style={{
        background: "var(--color-surface)",
        border: "1px solid var(--color-border)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <button type='button' onClick={onOpen} className='w-full text-left'>
        <div className='flex items-start justify-between gap-3'>
          <div className='flex items-center gap-3 min-w-0'>
            <span
              className='w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0'
              style={{
                background: record.isActive
                  ? transactionTypeStyle[record.type].background
                  : "var(--color-background)",
              }}
            >
              {mark}
            </span>
            <div className='min-w-0'>
              <p
                className='font-semibold text-foreground truncate'
                style={{ fontFamily: "var(--font-display)" }}
              >
                {record.merchant || "Untitled"}
              </p>
              <p className='text-xs text-muted truncate'>
                {record.category?.name || "Uncategorized"}
              </p>
            </div>
          </div>
          <p
            className='font-bold shrink-0'
            style={{ fontFamily: "var(--font-display)", color: tone }}
          >
            {formatInr(record.amount)}
          </p>
        </div>
        <p className='text-xs text-muted mt-3'>
          {FREQUENCY_LABEL[record.frequency]} · Next run:{" "}
          {formatScheduleDate(record.nextRunDate, timeZone)}
        </p>
      </button>
      <div className='flex items-center justify-between mt-3'>
        <span
          className='inline-flex items-center gap-1.5 text-xs font-medium'
          style={{
            color: record.isActive
              ? "var(--color-income)"
              : "var(--color-subtle)",
          }}
        >
          <span
            className='w-2 h-2 rounded-full'
            style={{ background: "currentColor" }}
          />
          {record.isActive ? "Active" : "Paused"}
        </span>
        <div className='relative' ref={menuRef}>
          <button
            type='button'
            aria-label='Schedule actions'
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            className='px-2 py-1 text-subtle'
          >
            ⋯
          </button>
          {menuOpen && (
            <div
              role='menu'
              className='absolute right-0 bottom-8 z-10 min-w-36 rounded-xl py-1'
              style={{
                background: "var(--color-surface)",
                border: "1px solid var(--color-border)",
                boxShadow: "var(--shadow-overlay)",
              }}
            >
              <button
                type='button'
                role='menuitem'
                className='w-full text-left px-3 py-2 text-sm hover:bg-background'
                onClick={() => {
                  setMenuOpen(false)
                  onToggleActive()
                }}
              >
                {record.isActive ? "Pause" : "Resume"}
              </button>
              <button
                type='button'
                role='menuitem'
                className='w-full text-left px-3 py-2 text-sm text-danger hover:bg-background'
                onClick={() => {
                  setMenuOpen(false)
                  onDelete()
                }}
              >
                Delete
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  )
}

function friendlyError(caught: unknown, fallback: string): string {
  if (
    caught instanceof ApiError &&
    caught.message === "Couldn’t reach the server."
  ) {
    return "Couldn’t reach the server. Check your connection and try again."
  }
  if (caught instanceof ApiError && caught.message.startsWith("Request failed"))
    return fallback
  return caught instanceof ApiError ? caught.message : fallback
}

export default RecurringPage
