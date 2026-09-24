import { z } from "zod"

const dateOrder = (value: { startDate?: string; endDate?: string }) => {
  if (!value.startDate || !value.endDate) {
    return true
  }

  return new Date(value.endDate).getTime() > new Date(value.startDate).getTime()
}

export const createBudgetSchema = z
  .object({
    categoryId: z.string().uuid(),
    amount: z.coerce.number().positive("Amount must be greater than zero"),
    currency: z.string().length(3).default("INR"),
    period: z.literal("MONTHLY"),
    startDate: z.string().datetime(),
    endDate: z.string().datetime(),
  })
  .refine(dateOrder, {
    message: "endDate must be after startDate",
    path: ["endDate"],
  })

export const updateBudgetSchema = z
  .object({
    categoryId: z.string().uuid().optional(),
    amount: z.coerce
      .number()
      .positive("Amount must be greater than zero")
      .optional(),
    currency: z.string().length(3).optional(),
    period: z.literal("MONTHLY").optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
  })
  .refine(dateOrder, {
    message: "endDate must be after startDate",
    path: ["endDate"],
  })

export const budgetUserIdQuerySchema = z.object({
  userId: z.string().uuid(),
})

export const budgetIdParamsSchema = z.object({
  id: z.string().uuid(),
})
