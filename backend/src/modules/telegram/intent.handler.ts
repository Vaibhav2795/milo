import {
  budgetService,
  categoryService,
  financialService,
  preferencesService,
  recurringTransactionService,
  transactionService,
} from "../index.js"
import type {
  CreateBudgetIntent,
  CreateRecurringTransactionIntent,
  CreateTransactionIntent,
  CreateTransactionsIntent,
  DeleteRecurringTransactionIntent,
  GetBudgetIntent,
  GetBudgetStatusIntent,
  UpdateBudgetIntent,
  UpdateRecurringTransactionIntent,
} from "../ai/ai.types.js"
import { BudgetConflictError } from "../budgets/budget.errors.js"
import type { BudgetView } from "../budgets/budget.types.js"
import { inferCategorySlug } from "../categories/category.inference.js"
import type { RoutedIntent } from "./message.router.js"
import type { TelegramMessage } from "./telegram.types.js"

type TransactionDraft = {
  type: CreateTransactionIntent["type"]
  amount: string
  merchant: string | null
  currency: string
  transactionDate: string | null
}

export async function handleIntent(
  intent: RoutedIntent,
  context: {
    userId: string
    message: TelegramMessage
    aiEnabled: boolean
  },
): Promise<string> {
  switch (intent.intent) {
    case "START":
      return [
        "Hi! I'm Milo 👋",
        "",
        "For now I'm running in POC mode.",
        "",
        "Try:",
        "/expense 450 Swiggy",
        "/income 210000 Salary",
        "/transfer 10000 Mom",
        "/summary",
        "/transactions",
      ].join("\n")

    case "CREATE_TRANSACTION":
      return createTransactionReply(intent, context.userId, context.message)

    case "CREATE_TRANSACTIONS":
      return createTransactionsReply(intent, context.userId, context.message)

    case "GET_SUMMARY": {
      const now = new Date()

      const summary = await financialService.getMonthlySummary(
        context.userId,
        now.getUTCFullYear(),
        now.getUTCMonth() + 1,
      )

      return formatSummaryReply(
        await replyLanguage(context.userId, intent.language),
        now.getUTCMonth(),
        summary,
      )
    }

    case "GET_BUDGET":
      return budgetLookupReply(intent, context.userId, "budget")

    case "GET_BUDGET_STATUS":
      return budgetLookupReply(intent, context.userId, "status")

    case "CREATE_BUDGET":
      return createBudgetReply(intent, context.userId)

    case "UPDATE_BUDGET":
      return updateBudgetReply(intent, context.userId)

    case "CREATE_RECURRING_TRANSACTION":
      return createRecurringReply(intent, context.userId)

    case "GET_RECURRING_TRANSACTIONS":
      return listRecurringReply(context.userId, intent.language)

    case "UPDATE_RECURRING_TRANSACTION":
      return updateRecurringReply(intent, context.userId)

    case "DELETE_RECURRING_TRANSACTION":
      return deleteRecurringReply(intent, context.userId)

    case "GET_TRANSACTIONS": {
      const transactions = await financialService.getRecentTransactions(
        context.userId,
        10,
      )

      if (transactions.length === 0) {
        return "Abhi koi transactions nahi hain."
      }

      const lines = transactions.map((transaction) => {
        const sign =
          transaction.type === "EXPENSE"
            ? "-"
            : transaction.type === "INCOME"
              ? "+"
              : "→"

        const merchant = transaction.merchant ?? "Unknown"

        return `${sign} ₹${transaction.amount.toString()} ${merchant}`
      })

      return ["Recent transactions:", "", ...lines].join("\n")
    }

    case "UNKNOWN":
      return unknownReply(intent.source, context.aiEnabled)
  }
}

async function createTransactionReply(
  intent: CreateTransactionIntent,
  userId: string,
  message: TelegramMessage,
): Promise<string> {
  const transaction = await createTransactionFromDraft(intent, userId, message)
  const label = intent.merchant?.trim() || "Unknown"
  const language = await replyLanguage(userId, intent.language)
  const amount = transaction.amount.toString()

  if (intent.type === "INCOME") {
    return [
      formatIncomeLine(language, amount),
      "",
      `Source: ${label}`,
      "Type: Income",
    ].join("\n")
  }

  if (intent.type === "TRANSFER") {
    return [
      formatTransferLine(language, amount),
      "",
      `To: ${label}`,
      "Type: Transfer",
    ].join("\n")
  }

  return [
    formatAddedLine(
      language,
      amount,
      label,
      categoryEmoji(transaction.category?.name),
    ),
    "",
    `Category: ${transaction.category?.name ?? "Other"}`,
    "Type: Expense",
  ].join("\n")
}

async function createTransactionsReply(
  intent: CreateTransactionsIntent,
  userId: string,
  message: TelegramMessage,
): Promise<string> {
  const language = await replyLanguage(userId, intent.language)
  const created = []

  for (const draft of intent.transactions) {
    const transaction = await createTransactionFromDraft(draft, userId, message)
    created.push({
      amount: transaction.amount.toString(),
      merchant: draft.merchant?.trim() || "Unknown",
      emoji: categoryEmoji(transaction.category?.name),
    })
  }

  const lines = created.map((transaction) =>
    formatAddedLine(
      language,
      transaction.amount,
      transaction.merchant,
      transaction.emoji,
    ),
  )

  return [formatBatchHeader(language, created.length), "", ...lines].join("\n")
}

async function createTransactionFromDraft(
  draft: TransactionDraft,
  userId: string,
  message: TelegramMessage,
) {
  const merchant = draft.merchant?.trim() || null
  const category = await categoryService.getCategoryBySlug(
    inferCategorySlug(merchant),
  )

  return transactionService.createTransaction({
    userId,
    type: draft.type,
    amount: draft.amount,
    merchant,
    currency: draft.currency,
    categoryId: category?.id ?? null,
    source: "TELEGRAM",
    sourceMessageId: String(message.message_id),
    rawInput: message.text,
    transactionDate: resolveTransactionDate(draft, message),
  })
}

async function budgetLookupReply(
  intent: GetBudgetIntent | GetBudgetStatusIntent,
  userId: string,
  mode: "budget" | "status",
): Promise<string> {
  const language = await replyLanguage(userId, intent.language)
  const category = await findCategory(intent.category)

  if (!category) {
    return missingCategoryReply(language, intent.category)
  }

  const budget = await findUserBudget(userId, category.id)

  if (mode === "budget") {
    if (!budget) {
      return missingBudgetReply(language, category.name)
    }

    return formatBudgetReply(language, budget)
  }

  const spent = await categorySpending(userId, category.id)

  if (!budget) {
    return formatSpendingWithoutBudgetReply(language, category.name, spent)
  }

  return formatBudgetStatusReply(language, budget)
}

async function categorySpending(userId: string, categoryId: string): Promise<string> {
  const now = new Date()
  const categories = await financialService.getCategorySummary(
    userId,
    now.getUTCFullYear(),
    now.getUTCMonth() + 1,
  )
  const match = categories.find((category) => category.categoryId === categoryId)

  return match?.amount.toString() ?? "0"
}

async function createBudgetReply(
  intent: CreateBudgetIntent,
  userId: string,
): Promise<string> {
  const language = await replyLanguage(userId, intent.language)
  const category = await findCategory(intent.category)

  if (!category) {
    return missingCategoryReply(language, intent.category)
  }

  const existing = await findUserBudget(userId, category.id)

  if (existing) {
    return budgetExistsReply(language, category.name)
  }

  const now = new Date()
  const startDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const endDate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999),
  )

  try {
    const budget = await budgetService.createBudget({
      userId,
      categoryId: category.id,
      amount: intent.amount,
      currency: "INR",
      period: "MONTHLY",
      startDate,
      endDate,
    })

    return budgetSavedReply(language, "created", category.name, budget.amount)
  } catch (error) {
    if (error instanceof BudgetConflictError) {
      return budgetExistsReply(language, category.name)
    }

    throw error
  }
}

async function updateBudgetReply(
  intent: UpdateBudgetIntent,
  userId: string,
): Promise<string> {
  const language = await replyLanguage(userId, intent.language)
  const category = await findCategory(intent.category)

  if (!category) {
    return missingCategoryReply(language, intent.category)
  }

  const existing = await findUserBudget(userId, category.id)

  if (!existing) {
    return missingBudgetReply(language, category.name)
  }

  const budget = await budgetService.updateBudget(userId, existing.id, {
    amount: intent.amount,
  })

  if (!budget) {
    return missingBudgetReply(language, category.name)
  }

  return budgetSavedReply(language, "updated", category.name, budget.amount)
}

async function findCategory(name: string) {
  const needle = name.trim().toLowerCase()
  const categories = await categoryService.getCategories()

  return (
    categories.find(
      (category) =>
        category.name.toLowerCase() === needle || category.slug === needle,
    ) ?? null
  )
}

async function findUserBudget(userId: string, categoryId: string) {
  const budgets = await budgetService.getBudgets(userId)

  return budgets.find((budget) => budget.category.id === categoryId) ?? null
}

function formatBudgetReply(language: ReplyLanguage, budget: BudgetView): string {
  const amount = formatInr({ toString: () => budget.amount })
  const name = budget.category.name

  switch (language) {
    case "ENGLISH":
      return `${name} budget: ${amount}`
    case "HINDI":
      return `${name} का बजट: ${amount}`
    case "HINGLISH":
      return `${name} ka budget: ${amount}`
  }
}

function formatBudgetStatusReply(
  language: ReplyLanguage,
  budget: BudgetView,
): string {
  const amount = formatInr({ toString: () => budget.amount })
  const spent = formatInr({ toString: () => budget.spent })
  const remaining = formatInr({ toString: () => budget.remaining })
  const name = budget.category.name
  const percentage = Number.isInteger(budget.percentage)
    ? String(budget.percentage)
    : budget.percentage.toFixed(1)

  if (language === "HINDI") {
    return [
      `${name} का बजट: ${amount}`,
      `खर्च: ${spent}`,
      `बाकी: ${remaining}`,
      `उपयोग: ${percentage}%`,
      budget.isOverBudget ? "आप बजट से ऊपर हैं।" : "आप बजट के अंदर हैं।",
    ].join("\n")
  }

  if (language === "HINGLISH") {
    return [
      `${name} ka budget: ${amount}`,
      `Spent: ${spent}`,
      `Bacha: ${remaining}`,
      `Used: ${percentage}%`,
      budget.isOverBudget ? "Aap budget se upar hain." : "Aap budget ke andar hain.",
    ].join("\n")
  }

  return [
    `${name} budget: ${amount}`,
    `Spent: ${spent}`,
    `Remaining: ${remaining}`,
    `Used: ${percentage}%`,
    budget.isOverBudget ? "You're over budget." : "You're within budget.",
  ].join("\n")
}

function missingCategoryReply(language: ReplyLanguage, category: string): string {
  switch (language) {
    case "ENGLISH":
      return `I couldn't find a ${category} category.`
    case "HINDI":
      return `${category} कैटेगरी नहीं मिली।`
    case "HINGLISH":
      return `${category} category nahi mili.`
  }
}

function formatSpendingWithoutBudgetReply(
  language: ReplyLanguage,
  category: string,
  spent: string,
): string {
  const amount = formatInr({ toString: () => spent })
  const hasSpent = spent !== "0" && !/^0(?:\.0+)?$/.test(spent)
  const missingBudget = missingBudgetReply(language, category)

  if (language === "HINDI") {
    const spending = hasSpent
      ? `आपने इस महीने ${category} पर ${amount} खर्च किए हैं।`
      : `आपने इस महीने ${category} पर कुछ खर्च नहीं किया।`

    return `${spending}\n${missingBudget}`
  }

  if (language === "HINGLISH") {
    const spending = hasSpent
      ? `Aapne is month ${category} pe ${amount} kharch kiye hain.`
      : `Aapne is month ${category} pe kuch kharch nahi kiya.`

    return `${spending}\n${missingBudget}`
  }

  const spending = hasSpent
    ? `You've spent ${amount} on ${category} this month.`
    : `You haven't spent anything on ${category} this month.`

  return `${spending}\n${missingBudget}`
}

function missingBudgetReply(language: ReplyLanguage, category: string): string {
  switch (language) {
    case "ENGLISH":
      return `You don't have a ${category} budget yet.`
    case "HINDI":
      return `आपका ${category} बजट सेट नहीं है।`
    case "HINGLISH":
      return `Aapka ${category} budget set nahi hai.`
  }
}

function budgetExistsReply(language: ReplyLanguage, category: string): string {
  switch (language) {
    case "ENGLISH":
      return `You already have a ${category} budget. Tell me the new amount to update it.`
    case "HINDI":
      return `${category} का बजट पहले से है। नया अमाउंट बताएं।`
    case "HINGLISH":
      return `${category} ka budget pehle se hai. Naya amount batao.`
  }
}

function budgetSavedReply(
  language: ReplyLanguage,
  action: "created" | "updated",
  category: string,
  amount: string,
): string {
  const formatted = formatInr({ toString: () => amount })

  if (language === "HINDI") {
    return action === "created"
      ? `${category} का बजट ${formatted} सेट कर दिया।`
      : `${category} का बजट ${formatted} अपडेट कर दिया।`
  }

  if (language === "HINGLISH") {
    return action === "created"
      ? `${category} ka budget ${formatted} set kar diya.`
      : `${category} ka budget ${formatted} update kar diya.`
  }

  return action === "created"
    ? `${category} budget set to ${formatted}.`
    : `${category} budget updated to ${formatted}.`
}

type ReplyLanguage = "ENGLISH" | "HINDI" | "HINGLISH"

async function createRecurringReply(
  intent: CreateRecurringTransactionIntent,
  userId: string,
) {
  const language = await replyLanguage(userId, intent.language)
  const draft = intent.transaction
  const category = await resolveRecurringCategory(draft.category, draft.merchant)
  const startDate = draft.startDate
    ? new Date(draft.startDate)
    : await todayInUserTimezone(userId)
  const nextRunDate = draft.nextRunDate ? new Date(draft.nextRunDate) : startDate
  const endDate = draft.endDate ? new Date(draft.endDate) : null

  const created = await recurringTransactionService.createRecurringTransaction({
    userId,
    categoryId: category?.id ?? null,
    type: draft.type,
    amount: draft.amount,
    currency: draft.currency,
    merchant: draft.merchant,
    frequency: draft.frequency,
    startDate,
    nextRunDate,
    endDate,
  })

  return formatRecurringCreatedReply(
    language,
    created.merchant ?? category?.name ?? "Recurring",
    formatInr({ toString: () => created.amount.toString() }),
    created.frequency,
    created.nextRunDate,
  )
}

async function listRecurringReply(
  userId: string,
  explicit: ReplyLanguage | undefined,
) {
  const language = await replyLanguage(userId, explicit)
  const records = await recurringTransactionService.getRecurringTransactions({
    userId,
    isActive: true,
  })

  if (records.length === 0) {
    return emptyRecurringReply(language)
  }

  const items = records.map((record) => ({
    name: record.merchant ?? record.category?.name ?? "Recurring",
    emoji: categoryEmoji(record.category?.name),
    amount: formatInr({ toString: () => record.amount.toString() }),
    frequency: frequencyLabel(language, record.frequency),
    nextRun: formatScheduleDate(language, record.nextRunDate),
  }))

  const title =
    language === "HINDI"
      ? "आपके recurring payments:"
      : language === "HINGLISH"
        ? "Aapke recurring payments:"
        : "Your recurring payments:"
  const nextTitle =
    language === "HINDI" ? "अगली तारीख:" : "Next runs:"

  return [
    title,
    "",
    ...items.map((item) => `${item.emoji} ${item.name} — ${item.amount} ${item.frequency}`),
    "",
    nextTitle,
    ...items.map((item) => `${item.name} — ${item.nextRun}`),
  ].join("\n")
}

async function updateRecurringReply(
  intent: UpdateRecurringTransactionIntent,
  userId: string,
) {
  const language = await replyLanguage(userId, intent.language)
  const records = await recurringTransactionService.getRecurringTransactions({
    userId,
    ...(intent.isActive === false
      ? { isActive: true }
      : intent.isActive === true
        ? { isActive: false }
        : {}),
  })
  const match = matchRecurring(records, intent.merchant)

  if (match.status === "none") {
    return missingRecurringReply(language, intent.merchant)
  }

  if (match.status === "many") {
    return ambiguousRecurringReply(language, intent.merchant)
  }

  const updated = await recurringTransactionService.updateRecurringTransaction(
    userId,
    match.record.id,
    {
      ...(intent.isActive != null && { isActive: intent.isActive }),
      ...(intent.amount != null && { amount: intent.amount }),
      ...(intent.nextRunDate != null && { nextRunDate: new Date(intent.nextRunDate) }),
    },
  )

  if (!updated) {
    return missingRecurringReply(language, intent.merchant)
  }

  const name = updated.merchant ?? intent.merchant

  if (intent.isActive === false) {
    return pausedRecurringReply(language, name)
  }

  if (intent.isActive === true) {
    return resumedRecurringReply(language, name)
  }

  if (intent.amount != null) {
    return `${name} recurring amount updated to ${formatInr({ toString: () => updated.amount.toString() })}.`
  }

  if (intent.nextRunDate != null) {
    return `${name} next run moved to ${formatScheduleDate(language, updated.nextRunDate)}.`
  }

  return `${name} recurring payment updated.`
}

async function deleteRecurringReply(
  intent: DeleteRecurringTransactionIntent,
  userId: string,
) {
  const language = await replyLanguage(userId, intent.language)
  const records = await recurringTransactionService.getRecurringTransactions({ userId })
  const match = matchRecurring(records, intent.merchant)

  if (match.status === "none") {
    return missingRecurringReply(language, intent.merchant)
  }

  if (match.status === "many") {
    return ambiguousRecurringReply(language, intent.merchant)
  }

  const deleted = await recurringTransactionService.deleteRecurringTransaction(
    userId,
    match.record.id,
  )

  if (!deleted) {
    return missingRecurringReply(language, intent.merchant)
  }

  const name = match.record.merchant ?? intent.merchant

  if (language === "HINDI") {
    return `${name} का recurring payment हटा दिया।`
  }

  if (language === "HINGLISH") {
    return `${name} ka recurring payment delete kar diya.`
  }

  return `${name} recurring payment deleted.`
}

async function resolveRecurringCategory(
  category: string | null,
  merchant: string | null,
) {
  if (category) {
    const direct = await findCategory(category)

    if (direct) {
      return direct
    }

    const inferred = await categoryService.getCategoryBySlug(inferCategorySlug(category))

    if (inferred) {
      return inferred
    }
  }

  return categoryService.getCategoryBySlug(inferCategorySlug(merchant))
}

async function todayInUserTimezone(userId: string) {
  const preferences = await preferencesService.find(userId)
  const timeZone = preferences?.timezone || "Asia/Kolkata"
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date())
  const year = parts.find((part) => part.type === "year")?.value
  const month = parts.find((part) => part.type === "month")?.value
  const day = parts.find((part) => part.type === "day")?.value

  return new Date(`${year}-${month}-${day}T00:00:00.000Z`)
}

function matchRecurring<T extends { merchant: string | null; category: { name: string } | null }>(
  records: T[],
  query: string,
): { status: "none" } | { status: "many" } | { status: "one"; record: T } {
  const needle = query.trim().toLowerCase()
  const matches = records.filter((record) => {
    const merchant = record.merchant?.toLowerCase() ?? ""
    const category = record.category?.name.toLowerCase() ?? ""

    return (
      merchant === needle ||
      merchant.includes(needle) ||
      category === needle ||
      category.includes(needle)
    )
  })

  if (matches.length === 0) {
    return { status: "none" }
  }

  if (matches.length > 1) {
    return { status: "many" }
  }

  return { status: "one", record: matches[0]! }
}

function formatRecurringCreatedReply(
  language: ReplyLanguage,
  name: string,
  amount: string,
  frequency: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY",
  nextRunDate: Date,
) {
  const when = formatScheduleDate(language, nextRunDate)
  const label = frequencyLabel(language, frequency)

  if (language === "HINDI") {
    return `${amount} का ${name} ${label} के लिए जोड़ दिया। अगली तारीख: ${when}।`
  }

  if (language === "HINGLISH") {
    return `${amount} ${name} ${label} schedule mein add kar diya. Next run: ${when}.`
  }

  return `${amount} ${name} scheduled ${label}. Next run: ${when}.`
}

function frequencyLabel(
  language: ReplyLanguage,
  frequency: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY",
) {
  if (language === "HINDI") {
    return {
      DAILY: "हर दिन",
      WEEKLY: "हर हफ्ते",
      MONTHLY: "हर महीने",
      YEARLY: "हर साल",
    }[frequency]
  }

  return {
    DAILY: "daily",
    WEEKLY: "weekly",
    MONTHLY: "monthly",
    YEARLY: "yearly",
  }[frequency]
}

function formatScheduleDate(language: ReplyLanguage, value: Date) {
  const date = value instanceof Date ? value : new Date(value)
  const day = date.getUTCDate()

  if (language === "HINDI") {
    return `${day} ${HINDI_MONTHS[date.getUTCMonth()]}`
  }

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

  return `${day} ${months[date.getUTCMonth()]}`
}

function emptyRecurringReply(language: ReplyLanguage) {
  if (language === "HINDI") {
    return "अभी कोई recurring transaction नहीं है।"
  }

  if (language === "HINGLISH") {
    return "Abhi koi recurring transaction nahi hai."
  }

  return "You don't have any recurring transactions yet."
}

function missingRecurringReply(language: ReplyLanguage, name: string) {
  if (language === "HINDI") {
    return `मुझे ${name} का recurring transaction नहीं मिला।`
  }

  if (language === "HINGLISH") {
    return `Mujhe ${name} ka recurring transaction nahi mila.`
  }

  return `I couldn't find a recurring transaction for ${name}.`
}

function ambiguousRecurringReply(language: ReplyLanguage, name: string) {
  if (language === "HINDI") {
    return `मुझे ${name} से कई recurring payments मिले। कौन सा मतलब है?`
  }

  if (language === "HINGLISH") {
    return `Mujhe ${name} ke kai recurring payments mile. Kaunsa?`
  }

  return `I found multiple recurring payments matching ${name}. Which one do you mean?`
}

function pausedRecurringReply(language: ReplyLanguage, name: string) {
  if (language === "HINDI") {
    return `${name} का recurring payment रोक दिया।`
  }

  if (language === "HINGLISH") {
    return `${name} ka recurring payment pause kar diya.`
  }

  return `${name} recurring payment paused.`
}

function resumedRecurringReply(language: ReplyLanguage, name: string) {
  if (language === "HINDI") {
    return `${name} का recurring payment फिर शुरू कर दिया।`
  }

  if (language === "HINGLISH") {
    return `${name} ka recurring payment resume kar diya.`
  }

  return `${name} recurring payment resumed.`
}

async function replyLanguage(
  userId: string,
  language: ReplyLanguage | undefined,
): Promise<ReplyLanguage> {
  const saved = await preferencesService.find(userId)

  if (saved) {
    return saved.language
  }

  return language ?? "HINGLISH"
}

function formatAddedLine(
  language: ReplyLanguage,
  amount: string,
  merchant: string,
  emoji: string,
): string {
  switch (language) {
    case "ENGLISH":
      return `₹${amount} added to ${merchant} ${emoji}`
    case "HINDI":
      return `₹${amount} ${merchant} में जोड़ दिया ${emoji}`
    case "HINGLISH":
      return `₹${amount} ${merchant} mein add kar diya ${emoji}`
  }
}

function formatIncomeLine(language: ReplyLanguage, amount: string): string {
  switch (language) {
    case "ENGLISH":
      return `₹${amount} income added 💰`
    case "HINDI":
      return `₹${amount} आय जोड़ दी 💰`
    case "HINGLISH":
      return `₹${amount} income add kar diya 💰`
  }
}

function formatTransferLine(language: ReplyLanguage, amount: string): string {
  switch (language) {
    case "ENGLISH":
      return `₹${amount} transfer recorded.`
    case "HINDI":
      return `₹${amount} ट्रांसफर दर्ज कर दिया।`
    case "HINGLISH":
      return `₹${amount} transfer record kar diya.`
  }
}

function formatBatchHeader(language: ReplyLanguage, count: number): string {
  switch (language) {
    case "ENGLISH":
      return `Added ${count} transactions:`
    case "HINDI":
      return `${count} लेन-देन जोड़ दिए:`
    case "HINGLISH":
      return `${count} transactions add kar diye:`
  }
}

function categoryEmoji(categoryName: string | null | undefined): string {
  switch (categoryName) {
    case "Food":
      return "🍔"
    case "Groceries":
      return "🛒"
    case "Transport":
      return "🚕"
    case "Fuel":
      return "⛽"
    case "Shopping":
      return "🛍️"
    case "Bills":
      return "💡"
    case "Entertainment":
      return "🎬"
    case "Travel":
      return "✈️"
    case "Healthcare":
      return "🏥"
    case "EMI":
      return "🏦"
    case "Investment":
      return "📈"
    case "Family":
      return "👨‍👩‍👦"
    case "Rent":
      return "🏠"
    case "Salary":
      return "💰"
    case "Other":
    default:
      return "💸"
  }
}

function resolveTransactionDate(
  draft: Pick<TransactionDraft, "transactionDate">,
  message: TelegramMessage,
): Date {
  if (!draft.transactionDate) {
    return new Date(message.date * 1000)
  }

  return new Date(draft.transactionDate)
}

function unknownReply(source: "command" | "ai", aiEnabled: boolean): string {
  if (source === "command") {
    return [
      "I didn't recognize that command.",
      "",
      "Try:",
      "/expense 450 Swiggy",
      "/income 210000 Salary",
      "/transfer 10000 Mom",
      "/summary",
      "/transactions",
    ].join("\n")
  }

  if (!aiEnabled) {
    return [
      "AI understanding isn't enabled yet.",
      "",
      "For now, try:",
      "/expense 450 Swiggy",
    ].join("\n")
  }

  return [
    "I didn't understand that.",
    "",
    "Try:",
    "/expense 450 Swiggy",
    'or say "spent 450 on Swiggy"',
  ].join("\n")
}

const HINDI_MONTHS = [
  "जनवरी",
  "फरवरी",
  "मार्च",
  "अप्रैल",
  "मई",
  "जून",
  "जुलाई",
  "अगस्त",
  "सितंबर",
  "अक्टूबर",
  "नवंबर",
  "दिसंबर",
]

function formatSummaryReply(
  language: ReplyLanguage,
  monthIndex: number,
  summary: {
    income: { toString(): string }
    expenses: { toString(): string }
    transfers: { toString(): string }
    netSavings: { toString(): string }
  },
): string {
  const income = formatInr(summary.income)
  const expenses = formatInr(summary.expenses)
  const transfers = formatInr(summary.transfers)
  const netSavings = formatInr(summary.netSavings)
  const month = getMonthName(monthIndex)

  if (language === "HINDI") {
    return [
      `📊 ${HINDI_MONTHS[monthIndex]} का सारांश`,
      "",
      `💰 आय: ${income}`,
      `💸 खर्च: ${expenses}`,
      `↔️ ट्रांसफर: ${transfers}`,
      `💵 बचत: ${netSavings}`,
    ].join("\n")
  }

  const title =
    language === "ENGLISH" ? `${month} Summary` : `${month} ka Summary`

  return [
    `📊 ${title}`,
    "",
    `💰 Income: ${income}`,
    `💸 Expenses: ${expenses}`,
    `↔️ Transfers: ${transfers}`,
    `💵 Net Savings: ${netSavings}`,
  ].join("\n")
}

function formatInr(value: { toString(): string }): string {
  const [whole = "", fraction = ""] = value.toString().split(".")
  const sign = whole.startsWith("-") ? "-" : ""
  const digits = sign ? whole.slice(1) : whole
  const grouped =
    digits.length > 3
      ? `${digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${digits.slice(-3)}`
      : digits
  const trimmedFraction = fraction.replace(/0+$/, "")

  return `₹${sign}${grouped}${trimmedFraction ? `.${trimmedFraction}` : ""}`
}

function getMonthName(month: number): string {
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2024, month, 1)))
}
