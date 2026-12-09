export const PREFERENCE_LANGUAGES = ["ENGLISH", "HINDI", "HINGLISH"] as const

export type PreferenceLanguage = (typeof PREFERENCE_LANGUAGES)[number]

export type UserPreferences = {
  language: PreferenceLanguage
  currency: string
  timezone: string
}

export type PreferencesResponse = {
  data: UserPreferences
}

export type UpdatePreferencesBody = {
  language?: PreferenceLanguage
  currency?: string
  timezone?: string
}

export const LANGUAGE_OPTIONS: { value: PreferenceLanguage; label: string }[] = [
  { value: "ENGLISH", label: "English" },
  { value: "HINGLISH", label: "Hinglish" },
  { value: "HINDI", label: "Hindi" },
]

export const CURRENCY_OPTIONS: { value: string; label: string }[] = [
  { value: "INR", label: "INR — Indian Rupee (₹)" },
]

export const TIMEZONE_OPTIONS: { value: string; label: string; detail: string }[] = [
  { value: "Asia/Kolkata", label: "Asia/Kolkata", detail: "India Standard Time" },
]
