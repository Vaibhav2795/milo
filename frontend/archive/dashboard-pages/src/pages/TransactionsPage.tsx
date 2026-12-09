import { type FC, useCallback, useEffect, useRef, useState } from "react"
import { useToast } from "../components/Toast"
import { TransactionListSkeleton } from "../components/Skeleton"
import { useNavigate, useSearchParams } from "react-router-dom"
import EmptyState from "../components/EmptyState"
import MonthPicker from "../components/MonthPicker"
import TransactionDetail from "../components/transactions/TransactionDetail"
import AddTransactionForm from "../components/transactions/AddTransactionForm"
import { useCategories } from "../hooks/useCategories"
import { useTransactions } from "../hooks/useTransactions"
import {
  formatInr,
  formatSignedAmount,
  formatTransactionDate,
} from "../lib/formatInr"
import { refreshFinancialData } from "../lib/refreshData"
import { useDismissOnOutside } from "../lib/useDismissOnOutside"
import {
  transactionIcon,
  transactionTypeStyle,
} from "../lib/transactionDisplay"
import {
  groupTransactionsByDate,
  monthBounds,
  pageCount,
} from "../lib/transactionGroups"
import { transactionFilterPath, type TransactionFilter } from "../lib/routes"
import type { TransactionType } from "../types/dashboard"
import type { TransactionRecord } from "../types/transaction"

const PAGE_LIMIT = 20
const TYPE_FILTERS: {
  id: "ALL" | TransactionType
  label: string
  query?: TransactionFilter
}[] = [
  { id: "ALL", label: "All" },
  { id: "EXPENSE", label: "Expenses", query: "expenses" },
  { id: "INCOME", label: "Income", query: "income" },
  { id: "TRANSFER", label: "Transfers", query: "transfer" },
]

function typeFromFilter(value: string | null): "ALL" | TransactionType {
  const match = TYPE_FILTERS.find((filter) => filter.query === value)
  return match?.id ?? "ALL"
}

type Props = {
  monthIndex: number
  year: number
  onMonthChange: (monthIndex: number) => void
}

const TransactionsPage: FC<Props> = ({ monthIndex, year, onMonthChange }) => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const typeFilter = typeFromFilter(searchParams.get("filter"))
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [showFilter, setShowFilter] = useState(false)
  const filterRef = useRef<HTMLDivElement>(null)
  const closeFilter = useCallback(() => setShowFilter(false), [])
  useDismissOnOutside(showFilter, filterRef, closeFilter)
  const toast = useToast()

  const period = { year, month: monthIndex + 1 }
  const bounds = monthBounds(period.year, period.month)

  useEffect(() => {
    setPage(1)
  }, [monthIndex, year, typeFilter])

  const { categories } = useCategories()
  const { transactions, total, limit, summary, isLoading, error } =
    useTransactions(
      {
        page,
        limit: PAGE_LIMIT,
        type: typeFilter === "ALL" ? undefined : typeFilter,
        categoryId: categoryId ?? undefined,
        from: bounds.from,
        to: bounds.to,
      },
      period,
      reloadKey,
    )

  const groups = groupTransactionsByDate(transactions)
  const pages = pageCount(total, limit || PAGE_LIMIT)
  const rangeStart = total === 0 ? 0 : (page - 1) * (limit || PAGE_LIMIT) + 1
  const rangeEnd = Math.min(page * (limit || PAGE_LIMIT), total)

  function resetPage() {
    setPage(1)
  }

  return (
    <div className='flex flex-col gap-5 p-6' style={{ maxWidth: "900px" }}>
      <div className='flex items-center justify-between gap-3 flex-wrap'>
        <div className='flex items-center gap-3 flex-wrap'>
          {summary && (
            <>
              <div
                className='flex items-center gap-2 rounded-xl px-3 py-2.5'
                style={{
                  background: "var(--color-olive-soft)",
                  border: "1px solid var(--color-border)",
                }}
              >
                <span
                  className='text-xs font-medium text-income'
                >
                  Income:{" "}
                  <span className='font-bold'>{formatInr(summary.income)}</span>
                </span>
              </div>
              <div
                className='flex items-center gap-2 rounded-xl px-3 py-2.5'
                style={{
                  background: "var(--color-primary-soft)",
                  border: "1px solid var(--color-border)",
                }}
              >
                <span
                  className='text-xs font-medium text-expense'
                >
                  Expense:{" "}
                  <span className='font-bold'>
                    {formatInr(summary.expenses)}
                  </span>
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      <div className='flex items-center justify-between gap-4 flex-wrap'>
        <div role='tablist' className='flex items-center gap-5 min-w-0'>
          {TYPE_FILTERS.map((filter) => {
            const selected = typeFilter === filter.id
            return (
              <button
                key={filter.id}
                type='button'
                role='tab'
                aria-selected={selected}
                onClick={() => navigate(transactionFilterPath(filter.query))}
                className='text-sm transition-colors'
                style={{
                  fontWeight: selected ? 600 : 500,
                  color: selected
                    ? "var(--color-primary)"
                    : "var(--color-muted)",
                  borderBottom: selected
                    ? "2px solid var(--color-primary)"
                    : "2px solid transparent",
                  paddingBottom: "6px",
                }}
              >
                {filter.label}
              </button>
            )
          })}
        </div>

        <div className='flex items-center gap-2 flex-wrap justify-end min-w-0'>
          <MonthPicker
            monthIndex={monthIndex}
            year={year}
            onMonthChange={onMonthChange}
          />
          <div className='relative' ref={filterRef}>
            <button
              type='button'
              onClick={() => setShowFilter((open) => !open)}
              className='flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors'
              style={{
                background: categoryId
                  ? "var(--color-primary-soft)"
                  : "var(--color-surface)",
                color: categoryId
                  ? "var(--color-primary)"
                  : "var(--color-muted)",
                border: `1px solid ${categoryId ? "var(--color-primary)" : "var(--color-border)"}`,
              }}
            >
              <svg
                width='14'
                height='14'
                viewBox='0 0 24 24'
                fill='none'
                stroke='currentColor'
                strokeWidth='2'
              >
                <polygon points='22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3' />
              </svg>
              Filter
            </button>
            {showFilter && (
              <div
                role='radiogroup'
                aria-label='Category'
                className='popover absolute right-0 top-full mt-2 rounded-2xl border z-50 overflow-hidden'
                style={{
                  background: "var(--color-surface)",
                  borderColor: "var(--color-border)",
                  minWidth: "240px",
                  maxHeight: "440px",
                  overflowY: "auto",
                  boxShadow: "var(--shadow-overlay)",
                  transformOrigin: "top right",
                }}
              >
                <CategoryRadio
                  label='All'
                  selected={categoryId === null}
                  onSelect={() => {
                    setCategoryId(null)
                    resetPage()
                    setShowFilter(false)
                  }}
                />
                <div style={{ borderTop: "1px solid var(--color-border)" }} />
                {categories.map((category) => (
                  <CategoryRadio
                    key={category.id}
                    label={category.name}
                    selected={categoryId === category.id}
                    onSelect={() => {
                      setCategoryId(category.id)
                      resetPage()
                      setShowFilter(false)
                    }}
                  />
                ))}
              </div>
            )}
          </div>
          <button
            type='button'
            onClick={() => setShowAdd(true)}
            className='flex items-center gap-2 rounded-xl px-4 py-2.5 text-on-accent text-sm font-semibold bg-primary hover:bg-primary-dark transition-colors'
          >
            <svg
              width='14'
              height='14'
              viewBox='0 0 24 24'
              fill='none'
              stroke='currentColor'
              strokeWidth='2.5'
            >
              <line x1='12' y1='5' x2='12' y2='19' />
              <line x1='5' y1='12' x2='19' y2='12' />
            </svg>
            Add Transaction
          </button>
        </div>
      </div>

      {!isLoading && !error && groups.length === 0 && (
        <EmptyState
          title='Create your first transaction'
          description='Record expenses, income, and transfers as they happen.'
          action='New transaction'
          onAction={() => setShowAdd(true)}
        />
      )}

      {(isLoading || error || groups.length > 0) && (
      <div
        className='rounded-2xl overflow-hidden bg-surface border border-border'
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        {isLoading && <TransactionListSkeleton />}

        {!isLoading && error && (
          <p
            className='px-6 py-16 text-sm text-muted text-center'
          >
            {error}
          </p>
        )}

        {!isLoading &&
          !error &&
          groups.map((group) => (
            <div key={group.label}>
              <div
                className='px-6 py-2.5 bg-background'
                style={{
                  borderBottom: "1px solid var(--color-border)",
                  borderTop: "1px solid var(--color-border)",
                }}
              >
                <p
                  className='text-xs font-semibold text-muted uppercase tracking-wide'
                  style={{
                    letterSpacing: "var(--tracking-label)",
                  }}
                >
                  {group.label}
                </p>
              </div>
              {group.transactions.map((transaction) => (
                <TransactionRow
                  key={transaction.id}
                  transaction={transaction}
                  onOpen={() => setSelectedId(transaction.id)}
                />
              ))}
            </div>
          ))}

        {!isLoading && !error && total > 0 && (
          <div
            className='flex items-center justify-between px-6 py-4 gap-3 flex-wrap'
            style={{ borderTop: "1px solid var(--color-border)" }}
          >
            <p
              className='text-xs text-subtle'
            >
              Showing {rangeStart}–{rangeEnd} of {total}
            </p>
            <div className='flex items-center gap-2'>
              <button
                type='button'
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1}
                className='rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors disabled:opacity-40'
                style={{
                  borderColor: "var(--color-border)",
                  color: "var(--color-muted)",
                }}
              >
                ← Prev
              </button>
              <span
                className='text-xs text-muted'
              >
                {page} / {pages}
              </span>
              <button
                type='button'
                onClick={() =>
                  setPage((current) => Math.min(pages, current + 1))
                }
                disabled={page >= pages}
                className='rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors disabled:opacity-40'
                style={{
                  borderColor: "var(--color-border)",
                  color: "var(--color-muted)",
                }}
              >
                Next →
              </button>
            </div>
          </div>
        )}
      </div>
      )}

      {selectedId && (
        <TransactionDetail
          transactionId={selectedId}
          categories={categories}
          onClose={() => setSelectedId(null)}
          onChanged={(message) => {
            setReloadKey((value) => value + 1)
            refreshFinancialData()
            if (message) toast.show(message)
          }}
        />
      )}

      {showAdd && (
        <AddTransactionForm
          onClose={() => setShowAdd(false)}
          onCreated={() => {
            setShowAdd(false)
            setPage(1)
            setReloadKey((value) => value + 1)
            refreshFinancialData()
            toast.show("Transaction added")
          }}
        />
      )}
    </div>
  )
}

const CategoryRadio: FC<{
  label: string
  selected: boolean
  onSelect: () => void
}> = ({ label, selected, onSelect }) => (
  <button
    type='button'
    role='radio'
    aria-checked={selected}
    onClick={onSelect}
    className='w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-background transition-colors'
  >
    <span
      className='flex items-center justify-center shrink-0'
      style={{
        width: "18px",
        height: "18px",
        borderRadius: "5px",
        background: selected ? "var(--color-income)" : "transparent",
        border: selected
          ? "1px solid var(--color-income)"
          : "1.5px solid var(--color-border)",
      }}
    >
      {selected && (
        <svg width='12' height='12' viewBox='0 0 24 24' fill='none'>
          <path
            d='M5 12.5l4.2 4.2L19 7.5'
            stroke='var(--color-on-accent)'
            strokeWidth='2.6'
            strokeLinecap='round'
            strokeLinejoin='round'
          />
        </svg>
      )}
    </span>
    <span
      className='text-sm text-foreground'
      style={{
        fontWeight: selected ? 500 : 400,
      }}
    >
      {label}
    </span>
  </button>
)

const TransactionRow: FC<{
  transaction: TransactionRecord
  onOpen: () => void
}> = ({ transaction, onOpen }) => {
  const style =
    transactionTypeStyle[transaction.type] ?? transactionTypeStyle.EXPENSE
  return (
    <button
      type='button'
      onClick={onOpen}
      className='w-full flex items-center gap-4 px-6 py-3.5 hover:bg-background transition-colors text-left'
      style={{ borderBottom: "1px solid var(--color-border)" }}
    >
      <div
        className='w-9 h-9 rounded-xl flex items-center justify-center text-base flex-shrink-0'
        style={{ background: style.background }}
      >
        {transactionIcon({
          type: transaction.type,
          categoryName: transaction.category?.name,
          categoryIcon: transaction.category?.icon,
        })}
      </div>
      <div className='flex-1 min-w-0'>
        <p
          className='text-sm font-semibold text-foreground truncate'
        >
          {transaction.merchant?.trim() || "Transaction"}
        </p>
        <p
          className='text-xs text-subtle mt-0.5 truncate'
        >
          {transaction.category?.name ?? "Uncategorized"}
        </p>
      </div>
      <div className='text-right flex-shrink-0'>
        <p
          className='text-sm font-bold'
          style={{
            fontFamily: "var(--font-display)",
            color: style.color,
          }}
        >
          {formatSignedAmount(transaction.type, transaction.amount)}
        </p>
        <p
          className='text-xs text-subtle'
        >
          {formatTransactionDate(transaction.transactionDate)}
        </p>
      </div>
    </button>
  )
}

export default TransactionsPage
