import { useCallback, useEffect, useState } from "react"
import { listRecurringTransactions } from "../api/recurring"
import { ApiError } from "../lib/apiClient"
import type { RecurringFilter, RecurringTransaction } from "../types/recurring"

type RecurringState = {
  records: RecurringTransaction[]
  isLoading: boolean
  error: string | null
  reload: () => void
}

function activeFirst(records: RecurringTransaction[]): RecurringTransaction[] {
  return [...records].sort((left, right) => {
    if (left.isActive !== right.isActive) return left.isActive ? -1 : 1
    return left.nextRunDate.localeCompare(right.nextRunDate)
  })
}

export function useRecurringTransactions(filter: RecurringFilter): RecurringState {
  const [records, setRecords] = useState<RecurringTransaction[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshToken, setRefreshToken] = useState(0)

  const reload = useCallback(() => setRefreshToken((value) => value + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    setIsLoading(true)
    setError(null)

    listRecurringTransactions(filter, controller.signal)
      .then((response) => {
        setRecords(activeFirst(response.data))
        setIsLoading(false)
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return
        setRecords([])
        setError(caught instanceof ApiError ? caught.message : "Couldn’t load recurring transactions.")
        setIsLoading(false)
      })

    return () => controller.abort()
  }, [filter, refreshToken])

  return { records, isLoading, error, reload }
}
