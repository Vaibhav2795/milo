import { useEffect, useMemo, useSyncExternalStore } from "react"
import { createCategory, deleteCategory, listCategories, renameCategory } from "../api/categories"
import { ApiError } from "../lib/apiClient"
import { forgetCategoryLook, rememberCategoryLooks } from "../lib/transactionDisplay"
import type { Category } from "../types/category"

/**
 * One list of categories for the whole app, so a category made in a picker, in
 * chat or in Settings shows up everywhere at once with its icon.
 */
type State = { categories: Category[]; isLoading: boolean; error: string | null }

let state: State = { categories: [], isLoading: true, error: null }
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function set(next: Partial<State>) {
  state = { ...state, ...next }
  rememberCategoryLooks(state.categories)
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Loads the list once; `force` fetches it again (after chat made one, say). */
export function loadCategories(force = false): Promise<void> {
  if (loading && !force) return loading
  loading = listCategories()
    .then((response) => set({ categories: response.data, isLoading: false, error: null }))
    .catch((caught: unknown) => {
      loading = null
      set({ isLoading: false, error: caught instanceof ApiError ? caught.message : "Couldn’t load categories." })
    })
  return loading
}

function sorted(categories: Category[]) {
  return [...categories].sort((a, b) => a.name.localeCompare(b.name))
}

/** Makes one (or finds the one they already have by that name) and adds it to the list. */
export async function addCategory(name: string): Promise<{ category: Category; existed: boolean }> {
  const result = await createCategory(name)
  if (!state.categories.some((category) => category.id === result.category.id)) {
    set({ categories: sorted([...state.categories, result.category]) })
  }
  return result
}

export async function changeCategoryName(id: string, name: string): Promise<Category> {
  const before = state.categories.find((category) => category.id === id)
  const renamed = await renameCategory(id, name)
  if (before) forgetCategoryLook(before.name)
  set({ categories: sorted(state.categories.map((category) => (category.id === id ? renamed : category))) })
  return renamed
}

export async function removeCategory(id: string) {
  const result = await deleteCategory(id)
  const gone = state.categories.find((category) => category.id === id)
  if (gone) forgetCategoryLook(gone.name)
  set({ categories: state.categories.filter((category) => category.id !== id) })
  return result
}

/** For tests: start from nothing loaded. */
export function resetCategories() {
  state = { categories: [], isLoading: true, error: null }
  loading = null
}

export function useCategories() {
  const current = useSyncExternalStore(subscribe, () => state)
  useEffect(() => {
    void loadCategories()
  }, [])
  return current
}

/** Category names for word suggestions; loads them only once someone starts typing a word. */
export function useCategoryNames(wanted: boolean): string[] {
  const current = useSyncExternalStore(subscribe, () => state)
  useEffect(() => {
    if (wanted) void loadCategories().catch(() => {})
  }, [wanted])
  return useMemo(() => current.categories.map((category) => category.name), [current.categories])
}
