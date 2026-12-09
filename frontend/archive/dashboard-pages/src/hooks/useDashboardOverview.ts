import { useEffect, useState } from "react"
import { getDashboardOverview } from "../api/dashboard"
import { ApiError } from "../lib/apiClient"
import { subscribeFinancialRefresh } from "../lib/refreshData"
import type { DashboardOverview } from "../types/dashboard"

type DashboardOverviewState = {
  data: DashboardOverview | null
  isLoading: boolean
  error: string | null
}

export function useDashboardOverview(): DashboardOverviewState {
  const [state, setState] = useState<DashboardOverviewState>({
    data: null,
    isLoading: true,
    error: null,
  })

  const [refreshToken, setRefreshToken] = useState(0)

  useEffect(() => subscribeFinancialRefresh(() => setRefreshToken((value) => value + 1)), [])

  useEffect(() => {
    const controller = new AbortController()

    setState({ data: null, isLoading: true, error: null })

    getDashboardOverview(controller.signal)
      .then((data) => {
        setState({ data, isLoading: false, error: null })
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return
        const message = error instanceof ApiError ? error.message : "Couldn’t load the dashboard."
        setState({ data: null, isLoading: false, error: message })
      })

    return () => controller.abort()
  }, [refreshToken])

  return state
}
