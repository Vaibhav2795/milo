import { z } from "zod"

import { parseGoalDate } from "./goal.schemas.js"

const amountSchema = z
  .string()
  .trim()
  .regex(/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/)
  .refine((value) => value !== "0" && value !== "0.0" && value !== "0.00", {
    message: "Contribution amount must be greater than zero",
  })

export const createContributionSchema = z.object({
  amount: amountSchema,
  currency: z
    .string()
    .trim()
    .length(3)
    .transform((value) => value.toUpperCase())
    .refine((value) => /^[A-Z]{3}$/.test(value))
    .optional(),
  contributionDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}(?:T.*)?$/)
    .refine((value) => !Number.isNaN(parseGoalDate(value).getTime()))
    .optional(),
  note: z.string().trim().max(255).nullable().optional(),
  transactionId: z.string().uuid().nullable().optional(),
})

export const goalContributionParamsSchema = z.object({
  goalId: z.string().uuid(),
  contributionId: z.string().uuid().optional(),
})
