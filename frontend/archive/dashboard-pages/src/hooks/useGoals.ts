import { useCallback, useEffect, useState } from "react"
import { getGoalsSummary, listGoals } from "../api/goals"
import type { Goal, GoalSummary } from "../types/goal"

const EMPTY_SUMMARY: GoalSummary = {
  totalTargetAmount: "0.00",
  totalContributedAmount: "0.00",
  completedGoalCount: 0,
  activeGoalCount: 0,
}

export function useGoals() {
  const [goals, setGoals] = useState<Goal[]>([])
  const [summary, setSummary] = useState<GoalSummary>(EMPTY_SUMMARY)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshToken, setRefreshToken] = useState(0)

  const reload = useCallback(() => setRefreshToken((value) => value + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    setIsLoading(true)
    setError(null)

    Promise.all([listGoals(controller.signal), getGoalsSummary(controller.signal)])
      .then(([goalList, goalSummary]) => {
        setGoals(goalList.data)
        setSummary(goalSummary.data)
        setIsLoading(false)
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return
        setGoals([])
        setSummary(EMPTY_SUMMARY)
        setError("Couldn’t load your goals.")
        setIsLoading(false)
      })

    return () => controller.abort()
  }, [refreshToken])

  return { goals, summary, isLoading, error, reload }
}
