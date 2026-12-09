import { createPhotoReader, type PhotoReader } from "../vision/photo-reader.js"
import type { PrismaClient } from "../../generated/prisma/client.js"
import type { CreateTransactionInput, UpdateTransactionInput } from "../transactions/transaction.types.js"
import type { TransactionQueryInput } from "../transactions/transaction-query.types.js"
import type { Understander } from "./understand.js"
import type { Allowance } from "../usage/allowance.service.js"

export type TransactionRecord = {
  id: string
  type: "EXPENSE" | "INCOME" | "TRANSFER"
  amount: { toString(): string }
  merchant: string | null
  description?: string | null
  transactionDate: Date
  category?: { id: string; name: string } | null
}

/**
 * What makes a new entry look like one already saved: same direction and amount,
 * within `days` of its date, and either the same pasted text or (unless
 * `sameTextOnly`) the same payee ("Airtel" matches "Airtel Wi-Fi").
 */
export type RepeatCheck = {
  type: "EXPENSE" | "INCOME" | "TRANSFER"
  amount: string
  merchant: string | null
  rawInput: string
  date: Date
  days: number
  sameTextOnly?: boolean
}

/** Lower-case letters and digits only, so spacing and punctuation don't matter. */
const squash = (text: string | null | undefined) => (text ?? "").toLowerCase().replace(/[^a-z0-9\u0900-\u097f]/g, "")

export function isRepeat(saved: { merchant: string | null; rawInput?: string | null }, check: RepeatCheck): boolean {
  const text = squash(check.rawInput)
  if (text && squash(saved.rawInput) === text) return true
  if (check.sameTextOnly) return false
  const a = squash(saved.merchant)
  const b = squash(check.merchant)
  return a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a))
}

export type Category = { id: string; name: string; userId?: string | null; glyph?: string | null; tone?: string | null }

export type BudgetRecord = {
  id: string
  category: { id: string; name: string }
  amount: string
  spent: string
  percentage: number
  isOverBudget: boolean
}

export type GoalRecord = {
  id: string
  name: string
  targetAmount: { toString(): string }
  targetDate: Date | null
  status: "ACTIVE" | "COMPLETED" | "ARCHIVED"
  contributedAmount: string
  progressPercentage: number
}

export type RecurringRecord = {
  id: string
  type: "EXPENSE" | "INCOME" | "TRANSFER"
  amount: { toString(): string }
  merchant: string | null
  frequency: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"
  nextRunDate: Date
  /** The last payment's date (an EMI's final instalment), or none. */
  endDate?: Date | null
  isActive: boolean
  category: { id: string; name: string } | null
}

export type RuleRecord = { canonicalMerchant: string; category: { id: string; name: string } }

/** Everything the assistant needs from the rest of the app. */
export interface AssistantDeps {
  prisma: Pick<PrismaClient, "chatDraft">
  understander: Understander | null
  /** The free plan's daily allowance. Absent: no limits (tests, self-hosting). */
  allowance?: Allowance | null
  /** Reads receipts and UPI screenshots. Null when no vision model is set up. */
  photos?: PhotoReader | null
  transactions: {
    create(input: CreateTransactionInput): Promise<TransactionRecord>
    update(userId: string, id: string, input: UpdateTransactionInput): Promise<TransactionRecord | null>
    delete(userId: string, id: string): Promise<boolean>
    query(input: TransactionQueryInput): Promise<{ items: TransactionRecord[]; total: number; hasMore: boolean }>
    /** True when a chat-sourced transaction already carries this bank reference. */
    hasBankReference(userId: string, reference: string): Promise<boolean>
    /** The user's transactions with these ids, as they are now; missing ones are left out. */
    byIds(userId: string, ids: string[]): Promise<TransactionRecord[]>
    /** A saved payment this one looks like a repeat of (see RepeatCheck), or null. */
    findRepeat?(userId: string, check: RepeatCheck): Promise<TransactionRecord | null>
  }
  categories: {
    /**
     * The merchant's display name and category, after the user's own rules.
     * Given the type, a guess that can't fit it is dropped: income never lands in EMI.
     */
    categorize(
      userId: string,
      merchant: string | null,
      type?: "EXPENSE" | "INCOME" | "TRANSFER",
    ): Promise<{ merchant: string | null; category: Category | null }>
    /** A category this user may use (built-in or their own); null for anyone else's. */
    byId(userId: string, id: string): Promise<Category | null>
    /** By name or slug, among the built-in categories and the user's own. */
    byName(userId: string, name: string): Promise<Category | null>
    /** Every category the user can choose from, built-in and their own. */
    list(userId: string): Promise<Category[]>
    /** Makes one of their own; throws CategoryExistsError (with the existing one), CategoryNameError or CategoryLimitError. */
    create(userId: string, name: string): Promise<Category>
    /** Deletes one of their own (its transactions move to Other). */
    remove(userId: string, id: string): Promise<void>
  }
  summary(userId: string, year: number, month: number): Promise<{
    income: { toString(): string }
    expenses: { toString(): string }
    transfers: { toString(): string }
    netSavings: { toString(): string }
  }>
  /** The month's spending by category, in no particular order. */
  categoryTotals(userId: string, year: number, month: number): Promise<{ categoryName: string; amount: { toString(): string } }[]>
  timeZone(userId: string): Promise<string>
  budgets: {
    list(userId: string): Promise<BudgetRecord[]>
    create(input: { userId: string; categoryId: string; amount: string }): Promise<BudgetRecord>
    update(userId: string, id: string, amount: string): Promise<BudgetRecord | null>
    delete(userId: string, id: string): Promise<boolean>
  }
  goals: {
    list(userId: string): Promise<GoalRecord[]>
    get(userId: string, id: string): Promise<GoalRecord | null>
    create(input: { userId: string; name: string; targetAmount: string; targetDate: Date | null }): Promise<{ id: string }>
    update(
      userId: string,
      id: string,
      input: { name?: string; targetAmount?: string; targetDate?: Date | null; status?: GoalRecord["status"] },
    ): Promise<unknown | null>
    delete(userId: string, id: string): Promise<boolean>
    addSaving(input: { userId: string; goalId: string; amount: string; note: string | null }): Promise<{ id: string } | null>
    removeSaving(userId: string, goalId: string, savingId: string): Promise<boolean>
  }
  recurring: {
    list(userId: string): Promise<RecurringRecord[]>
    create(input: {
      userId: string
      type: RecurringRecord["type"]
      amount: string
      merchant: string | null
      categoryId: string | null
      frequency: RecurringRecord["frequency"]
      startDate: Date
      nextRunDate: Date
      endDate?: Date | null
    }): Promise<RecurringRecord>
    update(
      userId: string,
      id: string,
      input: { amount?: string; isActive?: boolean; nextRunDate?: Date; endDate?: Date | null },
    ): Promise<RecurringRecord | null>
    delete(userId: string, id: string): Promise<boolean>
  }
  rules: {
    list(userId: string): Promise<RuleRecord[]>
    set(input: { userId: string; merchant: string; categoryId: string }): Promise<RuleRecord | null>
    delete(userId: string, merchant: string): Promise<boolean>
  }
  insights(userId: string): Promise<{ type: string; title: string; description: string }[]>
}

/** Where money coming in can belong. Spending categories (EMI, Food…) never fit income. */
export const MONEY_IN_SLUGS = new Set(["salary", "work", "investment", "finance", "gifts", "family", "transfers", "other"])

/** Wires the real services. Imported lazily so the module graph stays light in tests. */
export async function createAssistantDeps(): Promise<AssistantDeps> {
  const [
    { prisma },
    modules,
    { env },
    { createAIProvider },
    { Understander },
    { inferCategorySlug },
    { normalizeMerchant },
    { parseBankSms },
  ] = await Promise.all([
    import("../../db/prisma.js"),
    import("../index.js"),
    import("../../../config/env.js"),
    import("../ai/ai.factory.js"),
    import("./understand.js"),
    import("../categories/category.inference.js"),
    import("../transaction-input/merchant-normalizer.js"),
    import("../transaction-input/bank-sms.registry.js"),
  ])
  const {
    transactionService,
    categoryService,
    merchantRuleService,
    financialService,
    preferencesService,
    budgetService,
    goalService,
    goalContributionService,
    recurringTransactionService,
    insightsService,
  } = modules
  const provider = createAIProvider(env)

  return {
    prisma,
    understander: provider ? new Understander(provider) : null,
    photos: createPhotoReader(env),
    allowance: modules.allowanceService,
    transactions: {
      create: (input) => transactionService.createTransaction(input),
      update: (userId, id, input) => transactionService.updateTransaction(userId, id, input),
      delete: (userId, id) => transactionService.deleteTransaction(userId, id),
      query: (input) => transactionService.queryTransactions(input),
      byIds: (userId, ids) => transactionService.getTransactionsByIds(userId, ids),
      async findRepeat(userId, check) {
        const day = 24 * 60 * 60 * 1000
        const result = await transactionService.queryTransactions({
          userId,
          type: check.type,
          minAmount: check.amount,
          maxAmount: check.amount,
          dateFrom: new Date(check.date.getTime() - check.days * day),
          dateTo: new Date(check.date.getTime() + check.days * day),
          sortBy: "DATE_DESC",
          limit: 20,
        })
        const items = result.items as (TransactionRecord & { rawInput?: string | null })[]
        return items.find((saved) => isRepeat(saved, check)) ?? null
      },
      async hasBankReference(userId, reference) {
        const candidates = await transactionService.findTelegramByReference(userId, reference)
        return candidates.some(
          (transaction) =>
            transaction.rawInput !== null && parseBankSms(transaction.rawInput)?.reference === reference,
        )
      },
    },
    categories: {
      async categorize(userId, rawMerchant, type) {
        const normalized = normalizeMerchant(rawMerchant) ?? (rawMerchant?.trim() || null)
        const ruled = await merchantRuleService.apply(userId, normalized, rawMerchant)
        // The user's own rule always wins; only a guess has to fit the type.
        const guess = inferCategorySlug(ruled.merchant)
        const category = ruled.categoryId
          ? await categoryService.getCategoryById(ruled.categoryId)
          : await categoryService.getCategoryBySlug(type === "INCOME" && !MONEY_IN_SLUGS.has(guess) ? "other" : guess)
        return { merchant: ruled.merchant, category: category ?? null }
      },
      byId: async (userId, id) => (await categoryService.findForUser(userId, id)) ?? null,
      byName: async (userId, name) => (await categoryService.findByNameForUser(userId, name)) ?? null,
      list: (userId) => categoryService.listForUser(userId),
      create: (userId, name) => categoryService.create(userId, name),
      async remove(userId, id) {
        await categoryService.delete(userId, id)
      },
    },
    summary: (userId, year, month) => financialService.getMonthlySummary(userId, year, month),
    categoryTotals: (userId, year, month) => financialService.getCategorySummary(userId, year, month),
    timeZone: async (userId) => (await preferencesService.find(userId))?.timezone || "Asia/Kolkata",
    budgets: {
      list: (userId) => budgetService.getBudgets(userId),
      create({ userId, categoryId, amount }) {
        // Budgets are monthly, like the ones made on Telegram.
        const now = new Date()
        return budgetService.createBudget({
          userId,
          categoryId,
          amount,
          currency: "INR",
          period: "MONTHLY",
          startDate: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
          endDate: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999)),
        })
      },
      update: (userId, id, amount) => budgetService.updateBudget(userId, id, { amount }),
      delete: (userId, id) => budgetService.deleteBudget(userId, id),
    },
    goals: {
      list: (userId) => goalService.getGoalsWithProgress({ userId }),
      get: (userId, id) => goalService.getGoalWithProgress(userId, id),
      create: (input) => goalService.createGoal({ ...input, currency: "INR" }),
      update: (userId, id, input) => goalService.updateGoal(userId, id, input),
      delete: (userId, id) => goalService.deleteGoal(userId, id),
      addSaving: ({ userId, goalId, amount, note }) =>
        goalContributionService.createContribution({ userId, goalId, amount, note, currency: "INR" }),
      removeSaving: (userId, goalId, savingId) => goalContributionService.deleteContribution(userId, goalId, savingId),
    },
    recurring: {
      list: (userId) => recurringTransactionService.getRecurringTransactions({ userId }),
      create: (input) => recurringTransactionService.createRecurringTransaction({ ...input, currency: "INR" }),
      update: (userId, id, input) => recurringTransactionService.updateRecurringTransaction(userId, id, input),
      delete: (userId, id) => recurringTransactionService.deleteRecurringTransaction(userId, id),
    },
    rules: {
      list: (userId) => merchantRuleService.listRules(userId),
      set: (input) => merchantRuleService.upsertRule(input),
      delete: (userId, merchant) => merchantRuleService.deleteRule(userId, merchant),
    },
    insights: (userId) => insightsService.getInsights(userId),
  }
}
