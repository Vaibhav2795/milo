import { z } from "zod"

const messageLanguageSchema = z.enum(["ENGLISH", "HINDI", "HINGLISH"])

const transactionFieldsSchema = z.object({
  type: z.enum(["EXPENSE", "INCOME", "TRANSFER"]),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
  merchant: z.string().nullable(),
  currency: z.string().length(3),
  transactionDate: z.string().datetime().nullable(),
})

const createTransactionIntentSchema = z.object({
  intent: z.literal("CREATE_TRANSACTION"),
  language: messageLanguageSchema.optional(),
  type: z.enum(["EXPENSE", "INCOME", "TRANSFER"]),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
  merchant: z.string().nullable(),
  currency: z.string().length(3),
  transactionDate: z.string().datetime().nullable(),
})

const createTransactionsIntentSchema = z.object({
  intent: z.literal("CREATE_TRANSACTIONS"),
  language: messageLanguageSchema.optional(),
  transactions: z.array(transactionFieldsSchema).min(1),
})

const budgetCategorySchema = z.string().trim().min(1)
const budgetAmountSchema = z.string().regex(/^\d+(\.\d{1,2})?$/)

const getBudgetIntentSchema = z.object({
  intent: z.literal("GET_BUDGET"),
  language: messageLanguageSchema.optional(),
  category: budgetCategorySchema,
})

const getBudgetStatusIntentSchema = z.object({
  intent: z.literal("GET_BUDGET_STATUS"),
  language: messageLanguageSchema.optional(),
  category: budgetCategorySchema,
})

const createBudgetIntentSchema = z.object({
  intent: z.literal("CREATE_BUDGET"),
  language: messageLanguageSchema.optional(),
  category: budgetCategorySchema,
  amount: budgetAmountSchema,
})

const updateBudgetIntentSchema = z.object({
  intent: z.literal("UPDATE_BUDGET"),
  language: messageLanguageSchema.optional(),
  category: budgetCategorySchema,
  amount: budgetAmountSchema,
})

const recurringFrequencySchema = z.enum(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"])

const recurringTransactionFieldsSchema = z.object({
  type: z.enum(["EXPENSE", "INCOME", "TRANSFER"]),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
  merchant: z.string().nullable(),
  category: z.string().nullable(),
  frequency: recurringFrequencySchema,
  currency: z.string().length(3).default("INR"),
  startDate: z.string().datetime().nullable().optional(),
  endDate: z.string().datetime().nullable().optional(),
  nextRunDate: z.string().datetime().nullable().optional(),
})

const createRecurringIntentSchema = z.object({
  intent: z.literal("CREATE_RECURRING_TRANSACTION"),
  language: messageLanguageSchema.optional(),
  transaction: recurringTransactionFieldsSchema,
})

const getRecurringIntentSchema = z.object({
  intent: z.literal("GET_RECURRING_TRANSACTIONS"),
  language: messageLanguageSchema.optional(),
})

const updateRecurringIntentSchema = z.object({
  intent: z.literal("UPDATE_RECURRING_TRANSACTION"),
  language: messageLanguageSchema.optional(),
  merchant: z.string().trim().min(1),
  isActive: z.boolean().nullable().optional(),
  amount: budgetAmountSchema.nullable().optional(),
  nextRunDate: z.string().datetime().nullable().optional(),
})

const deleteRecurringIntentSchema = z.object({
  intent: z.literal("DELETE_RECURRING_TRANSACTION"),
  language: messageLanguageSchema.optional(),
  merchant: z.string().trim().min(1),
})

export const financialIntentSchema = z.discriminatedUnion("intent", [
  createTransactionIntentSchema,
  createTransactionsIntentSchema,
  getBudgetIntentSchema,
  getBudgetStatusIntentSchema,
  createBudgetIntentSchema,
  updateBudgetIntentSchema,
  createRecurringIntentSchema,
  getRecurringIntentSchema,
  updateRecurringIntentSchema,
  deleteRecurringIntentSchema,

  z.object({
    intent: z.literal("GET_SUMMARY"),
    language: messageLanguageSchema.optional(),
  }),

  z.object({
    intent: z.literal("GET_TRANSACTIONS"),
  }),

  z.object({
    intent: z.literal("UNKNOWN"),
  }),
])

export type FinancialIntent = z.infer<typeof financialIntentSchema>
