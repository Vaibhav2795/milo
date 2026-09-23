import { z } from "zod"

const createTransactionIntentSchema = z.object({
  intent: z.literal("CREATE_TRANSACTION"),
  type: z.enum(["EXPENSE", "INCOME", "TRANSFER"]),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
  merchant: z.string().nullable(),
  currency: z.string().length(3),
  transactionDate: z.string().datetime().nullable(),
})

export const financialIntentSchema = z.discriminatedUnion("intent", [
  createTransactionIntentSchema,

  z.object({
    intent: z.literal("GET_SUMMARY"),
  }),

  z.object({
    intent: z.literal("GET_TRANSACTIONS"),
  }),

  z.object({
    intent: z.literal("UNKNOWN"),
  }),
])

export type FinancialIntent = z.infer<typeof financialIntentSchema>
