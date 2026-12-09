import { useCallback, useEffect, useState } from "react"
import { listBudgets } from "../api/budgets"
import { listCategories } from "../api/categories"
import { ApiError } from "../lib/apiClient"
import { subscribeFinancialRefresh } from "../lib/refreshData"
import type { Budget } from "../types/budget"
import type { Category } from "../types/category"

type BudgetsState = {
  budgets: Budget[]
  categories: Category[]
  isLoading: boolean
  error: string | null
  reload: () => void
}

export function useBudgets(): BudgetsState {
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshToken, setRefreshToken] = useState(0)

  const reload = useCallback(() => setRefreshToken((value) => value + 1), [])

  useEffect(() => subscribeFinancialRefresh(() => setRefreshToken((value) => value + 1)), [])

  useEffect(() => {
    const controller = new AbortController()
    setIsLoading(true)
    setError(null)

    Promise.all([
      listBudgets(controller.signal),
      listCategories(controller.signal).catch(() => ({ data: [] as Category[] })),
    ])
      .then(([budgetList, categoryList]) => {
        setBudgets(budgetList.data)
        setCategories(categoryList.data)
        setIsLoading(false)
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return
        setError(caught instanceof ApiError ? caught.message : "Couldn’t load budgets.")
        setBudgets([])
        setIsLoading(false)
      })

    return () => controller.abort()
  }, [refreshToken])

  return { budgets, categories, isLoading, error, reload }
}
