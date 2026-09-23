import { z } from "zod"

export const transactionTypeSchema = z.enum(["EXPENSE", "INCOME", "TRANSFER"])

export const transactionSourceSchema = z.enum(["TELEGRAM", "WEB", "MANUAL"])

export const createTransactionSchema = z.object({
  type: transactionTypeSchema,

  amount: z.coerce.number().positive("Amount must be greater than zero"),

  currency: z.string().length(3).default("INR"),

  merchant: z.string().trim().max(255).nullable().optional(),

  categoryId: z.string().uuid().nullable().optional(),

  description: z.string().trim().max(1000).nullable().optional(),

  transactionDate: z.string().datetime().optional(),

  source: transactionSourceSchema,

  sourceMessageId: z.string().max(255).nullable().optional(),

  rawInput: z.string().max(5000).nullable().optional(),
})

export const updateTransactionSchema = z.object({
  type: transactionTypeSchema.optional(),

  amount: z.coerce
    .number()
    .positive("Amount must be greater than zero")
    .optional(),

  currency: z.string().length(3).optional(),

  merchant: z.string().trim().max(255).nullable().optional(),

  categoryId: z.string().uuid().nullable().optional(),

  description: z.string().trim().max(1000).nullable().optional(),

  transactionDate: z.string().datetime().optional(),
})

export const transactionUserIdQuerySchema = z.object({
  userId: z.string().uuid(),
})

export const transactionQuerySchema = z.object({
  userId: z.string().uuid(),

  page: z.coerce.number().int().positive().default(1),

  limit: z.coerce.number().int().positive().max(100).default(20),

  type: transactionTypeSchema.optional(),

  categoryId: z.string().uuid().optional(),

  from: z.string().datetime().optional(),

  to: z.string().datetime().optional(),
})

export const transactionIdParamsSchema = z.object({
  id: z.string().uuid(),
})
