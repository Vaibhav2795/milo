import { useCallback, useEffect, useState } from "react"
import { getFinancialInsights } from "../api/financial"
import { subscribeFinancialRefresh } from "../lib/refreshData"
import type { FinancialInsight } from "../types/insight"

type InsightsState = {
  insights: FinancialInsight[]
  isLoading: boolean
  error: string | null
  reload: () => void
}

const LOAD_ERROR = "Couldn’t load your insights."

export function useFinancialInsights(): InsightsState {
  const [insights, setInsights] = useState<FinancialInsight[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshToken, setRefreshToken] = useState(0)

  const reload = useCallback(() => setRefreshToken((value) => value + 1), [])

  useEffect(() => subscribeFinancialRefresh(() => setRefreshToken((value) => value + 1)), [])

  useEffect(() => {
    const controller = new AbortController()
    setIsLoading(true)
    setError(null)

    getFinancialInsights(controller.signal)
      .then((response) => {
        setInsights(response.data)
        setIsLoading(false)
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return
        setInsights([])
        setError(LOAD_ERROR)
        setIsLoading(false)
      })

    return () => controller.abort()
  }, [refreshToken])

  return { insights, isLoading, error, reload }
}
