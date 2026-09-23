import { z } from "zod"

export const financialQuerySchema = z.object({
  userId: z.string().uuid(),

  year: z.coerce.number().int().min(2000).max(2100).optional(),

  month: z.coerce.number().int().min(1).max(12).optional(),
})
