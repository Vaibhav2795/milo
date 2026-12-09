import { API_BASE_URL, ApiError, apiGet, apiSend, readErrorMessage } from "../lib/apiClient"
import type { Category, CategoryUsage } from "../types/category"

export function listCategories(signal?: AbortSignal): Promise<{ data: Category[] }> {
  return apiGet("/api/categories", signal)
}

/**
 * Makes a category of the user's own. When they already have one by that name
 * (built-in or theirs, "Food" or "Foods"), the server hands it back and so does
 * this, with `existed` set: whoever asked can simply use it.
 */
export async function createCategory(name: string): Promise<{ category: Category; existed: boolean }> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}/api/categories`, {
      method: "POST",
      credentials: "include",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    })
  } catch {
    throw new ApiError("Couldn’t reach the server.")
  }
  if (response.status === 409) {
    const body = (await response.json()) as { data: Category }
    return { category: body.data, existed: true }
  }
  if (!response.ok) throw new ApiError(await readErrorMessage(response), response.status)
  const body = (await response.json()) as { data: Category }
  return { category: body.data, existed: false }
}

export async function renameCategory(id: string, name: string): Promise<Category> {
  const body = await apiSend<{ data: Category }>(`/api/categories/${id}`, "PATCH", { name })
  return body!.data
}

export async function categoryUsage(id: string): Promise<CategoryUsage> {
  return (await apiGet<{ data: CategoryUsage }>(`/api/categories/${id}/usage`)).data
}

export async function deleteCategory(id: string): Promise<CategoryUsage & { movedTo: Category }> {
  const body = await apiSend<{ data: CategoryUsage & { movedTo: Category } }>(`/api/categories/${id}`, "DELETE")
  return body!.data
}
