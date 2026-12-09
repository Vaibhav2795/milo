import { useCallback, useEffect, useRef, useState } from "react"
import { getPreferences, updatePreferences } from "../api/preferences"
import { ApiError } from "../lib/apiClient"
import type { UpdatePreferencesBody, UserPreferences } from "../types/preferences"

type PreferencesState = {
  preferences: UserPreferences | null
  isLoading: boolean
  loadError: string | null
  saveError: string | null
  savingField: keyof UpdatePreferencesBody | null
  reload: () => void
  save: (patch: UpdatePreferencesBody) => Promise<void>
}

export function usePreferences(): PreferencesState {
  const [preferences, setPreferences] = useState<UserPreferences | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savingField, setSavingField] = useState<keyof UpdatePreferencesBody | null>(null)
  const [refreshToken, setRefreshToken] = useState(0)
  const preferencesRef = useRef<UserPreferences | null>(null)
  const savingRef = useRef(false)
  preferencesRef.current = preferences

  const reload = useCallback(() => setRefreshToken((value) => value + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    setIsLoading(true)
    setLoadError(null)

    getPreferences(controller.signal)
      .then((response) => {
        setPreferences(response.data)
        setIsLoading(false)
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return
        setLoadError(caught instanceof ApiError ? caught.message : "Couldn’t load preferences.")
        setPreferences(null)
        setIsLoading(false)
      })

    return () => controller.abort()
  }, [refreshToken])

  const save = useCallback(async (patch: UpdatePreferencesBody) => {
    const field = (Object.keys(patch)[0] ?? null) as keyof UpdatePreferencesBody | null
    if (!field || savingRef.current) return

    const previous = preferencesRef.current
    savingRef.current = true
    setSavingField(field)
    setSaveError(null)

    try {
      const response = await updatePreferences(patch)
      setPreferences(response.data)
    } catch (caught: unknown) {
      setPreferences(previous)
      setSaveError(caught instanceof ApiError ? caught.message : "Couldn’t save that preference.")
    } finally {
      savingRef.current = false
      setSavingField(null)
    }
  }, [])

  return { preferences, isLoading, loadError, saveError, savingField, reload, save }
}
