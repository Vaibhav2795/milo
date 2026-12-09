import { z } from "zod"

import { normalizeEmail } from "./email.js"

const MIN_PASSWORD_LENGTH = 8

export const authCredentialsSchema = z.object({
  email: z
    .string()
    .transform((value) => normalizeEmail(value))
    .pipe(z.email()),
  password: z.string().min(MIN_PASSWORD_LENGTH, "Password is too short"),
})

export type AuthCredentials = z.infer<typeof authCredentialsSchema>
