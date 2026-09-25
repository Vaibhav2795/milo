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

const optionalAmountSchema = z.string().regex(/^\d+(\.\d{1,2})?$/).nullable().optional()
const optionalTextSchema = z.string().trim().min(1).nullable().optional()
const optionalTypeSchema = z.enum(["EXPENSE", "INCOME", "TRANSFER"]).nullable().optional()
const optionalDateSchema = z.string().datetime().nullable().optional()

const transactionTargetSchema = z.object({
  amount: optionalAmountSchema,
  merchant: optionalTextSchema,
  category: optionalTextSchema,
  type: optionalTypeSchema,
  description: optionalTextSchema,
  transactionDate: optionalDateSchema,
  latest: z.boolean().optional(),
})

const transactionChangeSchema = z.object({
  amount: optionalAmountSchema,
  merchant: optionalTextSchema,
  category: optionalTextSchema,
  type: optionalTypeSchema,
  description: optionalTextSchema,
  transactionDate: optionalDateSchema,
})

const updateTransactionIntentSchema = z.object({
  intent: z.literal("UPDATE_TRANSACTION"),
  language: messageLanguageSchema.optional(),
  transactionId: z.string().uuid().nullable().optional(),
  target: transactionTargetSchema,
  changes: transactionChangeSchema,
})

const deleteTransactionIntentSchema = z.object({
  intent: z.literal("DELETE_TRANSACTION"),
  language: messageLanguageSchema.optional(),
  transactionId: z.string().uuid().nullable().optional(),
  target: transactionTargetSchema.omit({ description: true }),
})

const createMerchantRuleIntentSchema = z.object({
  intent: z.literal("CREATE_MERCHANT_RULE"),
  language: messageLanguageSchema.optional(),
  merchant: z.string().trim().min(1),
  category: z.string().trim().min(1),
})

const deleteMerchantRuleIntentSchema = z.object({
  intent: z.literal("DELETE_MERCHANT_RULE"),
  language: messageLanguageSchema.optional(),
  merchant: z.string().trim().min(1),
})

const getMerchantRulesIntentSchema = z.object({
  intent: z.literal("GET_MERCHANT_RULES"),
  language: messageLanguageSchema.optional(),
})

const queryAmountSchema = z
  .string()
  .regex(/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/)
  .nullable()

const queryDateSchema = z
  .string()
  .trim()
  .regex(
    /^(?:today|yesterday|this_month|last_month|last_7_days|this_week|\d{4}-\d{2}(?:-\d{2})?)$/,
  )
  .nullable()

const goalAmountSchema = z
  .string()
  .trim()
  .regex(/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/)
  .refine((value) => value !== "0" && value !== "0.0" && value !== "0.00")

const goalDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}(?:T.*)?$/)
  .nullable()

const goalStatusValueSchema = z.enum(["ACTIVE", "COMPLETED", "ARCHIVED"])

const createGoalIntentSchema = z.object({
  intent: z.literal("CREATE_GOAL"),
  language: messageLanguageSchema.optional(),
  goal: z.object({
    name: z.string().trim().min(1).max(100).nullable(),
    targetAmount: goalAmountSchema.nullable(),
    currency: z.string().trim().length(3).nullable().optional(),
    targetDate: goalDateSchema.optional(),
  }),
})

const getGoalsIntentSchema = z.object({
  intent: z.literal("GET_GOALS"),
  language: messageLanguageSchema.optional(),
  scope: z.enum(["ACTIVE", "ARCHIVED", "ALL"]).nullable().optional(),
})

const goalLookupSchema = {
  language: messageLanguageSchema.optional(),
  goalId: z.string().uuid().nullable().optional(),
  goalName: z.string().trim().min(1).max(100).nullable().optional(),
}

const getGoalIntentSchema = z.object({
  intent: z.literal("GET_GOAL"),
  ...goalLookupSchema,
})

const updateGoalIntentSchema = z.object({
  intent: z.literal("UPDATE_GOAL"),
  ...goalLookupSchema,
  changes: z.object({
    name: z.string().trim().min(1).max(100).nullable().optional(),
    targetAmount: goalAmountSchema.nullable().optional(),
    currency: z.string().trim().length(3).nullable().optional(),
    targetDate: goalDateSchema.optional(),
    status: goalStatusValueSchema.nullable().optional(),
  }),
})

const deleteGoalIntentSchema = z.object({
  intent: z.literal("DELETE_GOAL"),
  ...goalLookupSchema,
})

const createGoalContributionIntentSchema = z.object({
  intent: z.literal("CREATE_GOAL_CONTRIBUTION"),
  ...goalLookupSchema,
  amount: goalAmountSchema.nullable(),
  note: z.string().trim().max(255).nullable().optional(),
})

const getGoalProgressIntentSchema = z.object({
  intent: z.literal("GET_GOAL_PROGRESS"),
  ...goalLookupSchema,
})

const getGoalContributionsIntentSchema = z.object({
  intent: z.literal("GET_GOAL_CONTRIBUTIONS"),
  ...goalLookupSchema,
})

const deleteGoalContributionIntentSchema = z.object({
  intent: z.literal("DELETE_GOAL_CONTRIBUTION"),
  ...goalLookupSchema,
  contributionId: z.string().uuid().nullable().optional(),
  amount: goalAmountSchema.nullable().optional(),
  latest: z.boolean().nullable().optional(),
})

const getInsightsIntentSchema = z.object({
  intent: z.literal("GET_INSIGHTS"),
  language: messageLanguageSchema.optional(),
})

const getTransactionsIntentSchema = z.object({
  intent: z.literal("GET_TRANSACTIONS"),
  language: messageLanguageSchema.optional(),
  merchant: z.string().trim().min(1).max(255).nullable().optional(),
  category: z.string().trim().min(1).max(100).nullable().optional(),
  type: z.enum(["EXPENSE", "INCOME", "TRANSFER"]).nullable().optional(),
  dateFrom: queryDateSchema.optional(),
  dateTo: queryDateSchema.optional(),
  minAmount: queryAmountSchema.optional(),
  maxAmount: queryAmountSchema.optional(),
  sortBy: z
    .enum(["DATE_DESC", "DATE_ASC", "AMOUNT_DESC", "AMOUNT_ASC"])
    .nullable()
    .optional(),
  limit: z.number().int().positive().max(100).nullable().optional(),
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
  updateTransactionIntentSchema,
  deleteTransactionIntentSchema,
  createMerchantRuleIntentSchema,
  deleteMerchantRuleIntentSchema,
  getMerchantRulesIntentSchema,

  z.object({
    intent: z.literal("GET_SUMMARY"),
    language: messageLanguageSchema.optional(),
  }),

  getTransactionsIntentSchema,
  getInsightsIntentSchema,
  createGoalIntentSchema,
  getGoalsIntentSchema,
  getGoalIntentSchema,
  updateGoalIntentSchema,
  deleteGoalIntentSchema,
  createGoalContributionIntentSchema,
  getGoalProgressIntentSchema,
  getGoalContributionsIntentSchema,
  deleteGoalContributionIntentSchema,

  z.object({
    intent: z.literal("UNKNOWN"),
  }),
])

export type FinancialIntent = z.infer<typeof financialIntentSchema>
