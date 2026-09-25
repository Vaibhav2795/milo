import { z } from "zod"

export const parsedBankTransactionSchema = z.object({
  type: z.enum(["EXPENSE", "INCOME", "TRANSFER"]),
  amount: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/),
  currency: z.literal("INR"),
  merchant: z.string().nullable(),
  transactionDate: z.date().nullable(),
  reference: z.string().nullable(),
  accountLast4: z.string().regex(/^\d{4}$/).nullable(),
  rawInput: z.string(),
})
