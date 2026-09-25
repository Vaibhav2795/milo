import { z } from "zod"

const amountSchema = z
  .string()
  .trim()
  .regex(/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/)
  .refine((value) => value !== "0" && value !== "0.0" && value !== "0.00", {
    message: "Target amount must be greater than zero",
  })

const currencySchema = z
  .string()
  .trim()
  .length(3)
  .transform((value) => value.toUpperCase())
  .refine((value) => /^[A-Z]{3}$/.test(value), "Currency must be a 3-letter code")

const targetDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}(?:T.*)?$/)
  .refine((value) => !Number.isNaN(parseGoalDate(value).getTime()), "Invalid target date")

export const goalStatusSchema = z.enum(["ACTIVE", "COMPLETED", "ARCHIVED"])

export const goalUserIdQuerySchema = z.object({
  userId: z.string().uuid(),
  status: goalStatusSchema.optional(),
})

export const goalIdParamsSchema = z.object({
  id: z.string().uuid(),
})

export const createGoalSchema = z.object({
  name: z.string().trim().min(1).max(100),
  targetAmount: amountSchema,
  currency: currencySchema.optional(),
  targetDate: targetDateSchema.nullable().optional(),
  status: goalStatusSchema.optional(),
})

export const updateGoalSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    targetAmount: amountSchema.optional(),
    currency: currencySchema.optional(),
    targetDate: targetDateSchema.nullable().optional(),
    status: goalStatusSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "At least one field is required")

export function parseGoalDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00.000Z`)
  }

  return new Date(value)
}
