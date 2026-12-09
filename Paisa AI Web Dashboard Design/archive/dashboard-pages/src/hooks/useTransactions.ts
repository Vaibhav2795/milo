import { useEffect, useState } from "react"
import { getFinancialSummary } from "../api/financial"
import { listTransactions } from "../api/transactions"
import { ApiError } from "../lib/apiClient"
import type { FinancialSummary, TransactionListQuery, TransactionRecord } from "../types/transaction"

type TransactionsState = {
  transactions: TransactionRecord[]
  page: number
  limit: number
  total: number
  summary: FinancialSummary | null
  isLoading: boolean
  error: string | null
}

export function useTransactions(
  query: TransactionListQuery,
  period: { year: number; month: number } | null,
  refreshToken = 0,
) {
  const [state, setState] = useState<TransactionsState>({
    transactions: [],
    page: query.page,
    limit: query.limit,
    total: 0,
    summary: null,
    isLoading: true,
    error: null,
  })

  const queryKey = JSON.stringify({ query, period, refreshToken })

  useEffect(() => {
    const controller = new AbortController()
    setState((current) => ({ ...current, isLoading: true, error: null }))

    const transactionsRequest = listTransactions(query, controller.signal)
    const summaryRequest = period
      ? getFinancialSummary(period.year, period.month, controller.signal)
      : Promise.resolve(null)

    Promise.all([transactionsRequest, summaryRequest])
      .then(([list, summary]) => {
        setState((current) => ({
          transactions: list.data,
          page: list.meta.page,
          limit: list.meta.limit,
          total: list.meta.total,
          summary: summary?.data ?? null,
          isLoading: false,
          error: null,
        }))
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return
        const message = error instanceof ApiError ? error.message : "Couldn’t load transactions."
        setState((current) => ({
          ...current,
          isLoading: false,
          error: message,
          transactions: [],
          summary: null,
        }))
      })

    return () => controller.abort()
  }, [queryKey])

  return state
}
