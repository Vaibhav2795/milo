import { apiGet, apiSend } from "../lib/apiClient"
import type { PreferencesResponse, UpdatePreferencesBody } from "../types/preferences"

export function getPreferences(signal?: AbortSignal): Promise<PreferencesResponse> {
  return apiGet("/api/users/preferences", signal)
}

export function updatePreferences(body: UpdatePreferencesBody): Promise<PreferencesResponse> {
  return apiSend<PreferencesResponse>("/api/users/preferences", "PATCH", body) as Promise<PreferencesResponse>
}
