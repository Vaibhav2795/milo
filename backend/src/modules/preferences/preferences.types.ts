export const PREFERENCE_LANGUAGES = ["ENGLISH", "HINDI", "HINGLISH"] as const

export type PreferenceLanguage = (typeof PREFERENCE_LANGUAGES)[number]

export type UserPreferences = {
  language: PreferenceLanguage
  currency: string
  timezone: string
}

export type UpdatePreferencesInput = {
  language?: PreferenceLanguage
  currency?: string
  timezone?: string
}
