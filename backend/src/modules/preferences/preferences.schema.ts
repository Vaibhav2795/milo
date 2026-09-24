import { z } from "zod"

import { PREFERENCE_LANGUAGES } from "./preferences.types.js"

export const preferencesUserIdQuerySchema = z.object({
  userId: z.string().uuid(),
})

export const updatePreferencesSchema = z
  .object({
    language: z.enum(PREFERENCE_LANGUAGES).optional(),
    currency: z
      .string()
      .length(3)
      .regex(/^[A-Z]{3}$/, "Currency must be 3 uppercase letters")
      .optional(),
    timezone: z
      .string()
      .trim()
      .min(1)
      .refine(isIanaTimezone, "Timezone must be a valid IANA timezone")
      .optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one preference is required",
  })

function isIanaTimezone(value: string): boolean {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: value })
    return true
  } catch {
    return false
  }
}
