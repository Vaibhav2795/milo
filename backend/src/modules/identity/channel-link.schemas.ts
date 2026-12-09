import { z } from "zod"

const externalUserIdSchema = z.string().trim().min(1)
const optionalNameSchema = z.string().trim().min(1).optional()

export const linkTelegramSchema = z.object({
  externalUserId: externalUserIdSchema,
  username: optionalNameSchema,
  firstName: optionalNameSchema,
  lastName: optionalNameSchema,
})

export const linkWhatsAppSchema = z.object({
  externalUserId: externalUserIdSchema,
})

export type LinkTelegramInput = z.infer<typeof linkTelegramSchema>
export type LinkWhatsAppInput = z.infer<typeof linkWhatsAppSchema>
