import { z } from "zod"

import { transactionTypeSchema } from "../transactions/transaction.schemas.js"
import { recurringScheduleError } from "./recurring-transaction.validation.js"

export const recurringFrequencySchema = z.enum([
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "YEARLY",
])

const amountSchema = z.coerce
  .number()
  .positive("Amount must be greater than zero")

function assertSchedule(
  value: {
    startDate?: string
    nextRunDate?: string
    endDate?: string | null
  },
  ctx: z.RefinementCtx,
) {
  const message = recurringScheduleError({
    startDate: value.startDate ? new Date(value.startDate) : undefined,
    nextRunDate: value.nextRunDate ? new Date(value.nextRunDate) : undefined,
    endDate: value.endDate == null ? value.endDate : new Date(value.endDate),
  })

  if (message) {
    ctx.addIssue({
      code: "custom",
      message,
    })
  }
}

export const createRecurringTransactionSchema = z.object({
  type: transactionTypeSchema,

  amount: amountSchema,

  currency: z.string().length(3).default("INR"),

  merchant: z.string().trim().max(255).nullable().optional(),

  categoryId: z.string().uuid().nullable().optional(),

  description: z.string().trim().max(1000).nullable().optional(),

  frequency: recurringFrequencySchema,

  nextRunDate: z.string().datetime(),

  startDate: z.string().datetime(),

  endDate: z.string().datetime().nullable().optional(),

  isActive: z.boolean().optional(),
}).superRefine(assertSchedule)

export const updateRecurringTransactionSchema = z.object({
  type: transactionTypeSchema.optional(),

  amount: amountSchema.optional(),

  currency: z.string().length(3).optional(),

  merchant: z.string().trim().max(255).nullable().optional(),

  categoryId: z.string().uuid().nullable().optional(),

  description: z.string().trim().max(1000).nullable().optional(),

  frequency: recurringFrequencySchema.optional(),

  nextRunDate: z.string().datetime().optional(),

  startDate: z.string().datetime().optional(),

  endDate: z.string().datetime().nullable().optional(),

  isActive: z.boolean().optional(),
}).superRefine(assertSchedule)

export const recurringTransactionIdParamsSchema = z.object({
  id: z.string().uuid(),
})

export const recurringTransactionQuerySchema = z.object({
  userId: z.string().uuid(),

  isActive: z.preprocess((value) => {
    if (value === "true") {
      return true
    }

    if (value === "false") {
      return false
    }

    return value
  }, z.boolean().optional()),
})
