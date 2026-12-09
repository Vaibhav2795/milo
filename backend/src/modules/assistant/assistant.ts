import type { InboundMessage } from "../chat/inbound-message.js"
import { parseBankSms, parseBankSmsBatch } from "../transaction-input/bank-sms.registry.js"
import { normalizeParsedBankTransaction } from "../transaction-input/bank-sms.transaction.js"
import { isNonTransactionalIciciSms } from "../transaction-input/icici-bank.parser.js"
import { isKnownCommand, parseCommand } from "../telegram/telegram.parser.js"
import { resolveQueryDates } from "../transactions/transaction-query.dates.js"
import { TransactionQueryError } from "../transactions/transaction-query.validation.js"
import { CategoryLimitError, CategoryNameError, cleanCategoryName } from "../categories/category.service.js"
import type { TransactionQuerySort } from "../transactions/transaction-query.types.js"
import { patternKey } from "../merchant-rules/merchant-rule.service.js"
import type { AssistantDeps, Category, GoalRecord, RecurringRecord, TransactionRecord } from "./deps.js"
import {
  summarizeBudget,
  summarizeGoal,
  summarizeRecurring,
  summarizeRule,
  summarizeTransaction,
  type BudgetSummary,
  type CreateTransactionPayload,
  type RecurringDuePayload,
  type GoalSummary,
  type RecurringSummary,
  type RuleSummary,
  type TransactionFields,
  type TransactionKind,
  type TransactionSummary,
  type UpdateGoalPayload,
} from "./draft-kinds.js"
import { ChatDrafts, type DraftKind, type DraftView } from "./drafts.js"
import { detectLanguage, toAsciiDigits, type ReplyLanguage } from "./language.js"

/** Detected from the letters alone, so the AI's guess doesn't override them. */
const SCRIPT_SURE = new Set<ReplyLanguage>(["BENGALI", "TELUGU", "TAMIL", "GUJARATI", "URDU", "KANNADA", "ODIA", "MALAYALAM"])
import { quickBudget, quickCategory, quickParse, quickTopic, type QuickTopic } from "./quick-parse.js"
import { parseSlash, SLASH_HELP, type Period, type SlashCommand } from "./slash.js"
import type { PhotoInput, PhotoPayment } from "../vision/photo-reader.js"
import { formatInr, replies } from "./replies.js"
import { calculateNextRunDate } from "../recurring-transactions/recurring-transaction.schedule.js"
import { withAiContext } from "../usage/ai-usage.js"
import type { Understanding } from "./understand.js"

/** Above this, even a clear message gets a confirm card (guards against an extra zero). */
export const AUTO_SAVE_LIMIT = 50_000
/** Rows in a list Milo shows, and in each "Show more": a phone screen's worth. */
export const LIST_ROWS = 6

type Insight = { type: string; title: string; description: string }

/** What an assistant message stores besides its text. */
export type StoredPart =
  | { type: "drafts"; draftIds: string[] }
  | {
      type: "summary"
      year: number
      month: number
      income: string
      expenses: string
      transfers: string
      netSavings: string
      /** Where the money went: the biggest categories first, at most five. */
      categories: { name: string; amount: string }[]
    }
  | {
      type: "transactions"
      items: TransactionSummary[]
      total: number
      hasMore: boolean
      /** The filters behind the list, so the app can ask for the rest of it (missing on older messages). */
      query?: TransactionsQuery
    }
  | { type: "budgets"; items: BudgetSummary[] }
  | { type: "goals"; items: GoalSummary[] }
  | { type: "recurring"; items: RecurringSummary[] }
  | { type: "rules"; items: RuleSummary[] }
  | { type: "insights"; items: Insight[] }
  /** On the user's own message: a small thumbnail of a photo they sent (a data: URL, a few KB). */
  | { type: "image"; thumb: string }

export type Reply = {
  language: ReplyLanguage
  content: string
  parts: StoredPart[]
  /** How the message was understood, for logs and tests: never more than one AI call. */
  route: "sms" | "command" | "quick" | "ai" | "limit"
}

type Route = Reply["route"]

type Question = {
  topic: QuickTopic
  merchant?: string | null
  category?: string | null
  goal?: string | null
  type?: TransactionKind | null
  dateFrom?: string | null
  dateTo?: string | null
  minAmount?: string | null
  maxAmount?: string | null
  sortBy?: "DATE_DESC" | "AMOUNT_DESC" | null
  limit?: number | null
}

type DraftInput = { type: TransactionKind; amount: string | null; merchant: string | null; date: Date; note: string | null }

/** How a pinned command names its subject when a question follows it. */
const TOPIC_WORDS: Record<Exclude<QuickTopic, "transactions">, string> = {
  summary: "month",
  budgets: "budgets",
  goals: "goals",
  recurring: "subscriptions",
  rules: "merchant rules",
  insights: "spending",
}

/** Shared context for one message. */
type Turn = {
  userId: string
  message: InboundMessage
  language: ReplyLanguage
  english: string | null
  /** The message was read without guessing (no AI, or the AI was confident). */
  sure: boolean
  route: Route
}

export class Assistant {
  readonly drafts: ChatDrafts

  constructor(private readonly deps: AssistantDeps) {
    this.drafts = new ChatDrafts(deps)
  }

  async respond(userId: string, message: InboundMessage): Promise<Reply> {
    const language = detectLanguage(message.text)
    // "৪৫০ Swiggy" reads like "450 Swiggy": the quick paths below only know 0–9.
    const text = toAsciiDigits(message.text.trim())
    const turn = (route: Route, sure = true): Turn => ({ userId, message, language, english: null, sure, route })

    if (isNonTransactionalIciciSms(text)) {
      return this.say(turn("sms"), replies.cardPayment(language))
    }

    const batch = parseBankSmsBatch(text)
    if (batch) return this.bankSmsBatch(turn("sms"), batch)

    const sms = parseBankSms(text)
    if (sms) return this.bankSms(turn("sms"), sms)

    const slash = parseSlash(text)
    if (slash) return this.slash(turn("command"), slash)

    if (isKnownCommand(text)) return this.command(turn("command"))

    // "new category Food and Supplements": made straight away, with Undo.
    const categoryName = quickCategory(text)
    if (categoryName !== null) return this.createCategory(turn("quick"), categoryName)

    const budget = quickBudget(text)
    if (budget) {
      const category = await this.deps.categories.byName(userId, budget.category)
      if (category) return this.setBudget(turn("quick"), category, budget.amount)
    }

    const topic = quickTopic(text)
    if (topic) return this.answer(turn("quick"), { topic })

    const quick = quickParse(text)
    if (quick) {
      const date = quick.day === "yesterday" ? addDays(message.sentAt, -1) : message.sentAt
      return this.addTransactions(turn("quick"), [
        { type: quick.type, amount: quick.amount, merchant: quick.merchant, date, note: null },
      ])
    }

    if (!this.deps.understander) {
      return this.say(turn("quick"), replies.notUnderstood(language))
    }

    // Only here does a message cost anything, so only here does it count.
    const allowance = this.deps.allowance
    if (allowance) {
      const taken = await allowance.take(userId, "ai")
      if (!taken.ok) return this.say(turn("limit"), replies.aiLimit(language, taken.limit))
    }

    const understander = this.deps.understander
    const timeZone = await this.deps.timeZone(userId)
    const understood = await withAiContext({ userId, feature: featureOf(message) }, () =>
      understander.understand(text, dayInZone(message.sentAt, timeZone)),
    )

    if (!understood) {
      // Our failure, not theirs: it doesn't use up their allowance.
      await allowance?.giveBack(userId, "ai")
      return this.say(turn("ai"), replies.notUnderstood(language))
    }

    return this.act(
      {
        userId,
        message,
        // A script names its language for sure; the AI decides between English and romanised ones.
        language: SCRIPT_SURE.has(language) ? language : understood.language,
        english: understood.english || null,
        sure: understood.confidence === "high",
        route: "ai",
      },
      understood,
      timeZone,
    )
  }

  private async act(t: Turn, u: Understanding, timeZone: string): Promise<Reply> {
    const today = dayInZone(t.message.sentAt, timeZone)
    const at = (day: string | null) => (day && day !== today ? middayUtc(day) : t.message.sentAt)

    if (u.kind === "chat") return this.say(t, u.reply ?? replies.notUnderstood(t.language))
    if (u.kind === "ask") return this.answer(t, { topic: "summary", ...u.question })

    switch (u.about) {
      case "transaction":
        if (u.kind === "add") {
          if (u.transactions.length === 0) break
          return this.addTransactions(
            t,
            u.transactions.map((item) => ({ ...item, date: at(item.date) })),
          )
        }
        return this.changeTransaction(t, u, timeZone)

      case "budget": {
        const name = u.budget?.category
        if (!name) break
        const category = await this.deps.categories.byName(t.userId, name)
        if (!category) return this.say(t, replies.unknownCategory(t.language, name))
        if (u.kind === "delete") return this.deleteBudget(t, category)
        return this.setBudget(t, category, u.budget?.amount ?? null)
      }

      case "goal":
        if (u.kind === "add") return this.createGoal(t, u.goal ?? null)
        return this.changeGoal(t, u.kind, u.goal ?? null)

      case "saving":
        if (u.kind === "add" || u.kind === "edit") return this.addSaving(t, u.saving ?? null)
        break

      case "recurring":
        if (!u.recurring) break
        if (u.kind === "add") return this.createRecurring(t, u.recurring, at(u.recurring.start ?? null))
        return this.changeRecurring(t, u.kind, u.recurring)

      case "rule":
        if (!u.rule?.merchant) break
        if (u.kind === "delete") return this.deleteRule(t, u.rule.merchant)
        return this.setRule(t, u.rule.merchant, u.rule.category)
    }

    return this.say(t, replies.notUnderstood(t.language))
  }

  /* ---------- Transactions ---------- */

  /** New transactions: saved straight away when clear, otherwise a confirm card. */
  /**
   * Saves clear entries straight away and asks about the rest. `explicit` is a
   * typed command ("/income 120000 Salary"): nothing was guessed, so the
   * amount limit doesn't apply, and income needs no name.
   */
  private async addTransactions(t: Turn, drafts: DraftInput[], options: { explicit?: boolean } = {}): Promise<Reply> {
    const payloads: CreateTransactionPayload[] = []

    for (const draft of drafts) {
      const { merchant, category } = await this.deps.categories.categorize(t.userId, draft.merchant, draft.type)
      payloads.push({
        english: t.english,
        source: { channel: t.message.channel, messageId: t.message.messageId, rawInput: t.message.text },
        transaction: {
          type: draft.type,
          amount: draft.amount ?? "0",
          merchant,
          categoryId: category?.id ?? null,
          category: category?.name ?? null,
          date: draft.date.toISOString(),
          note: draft.note,
        },
      })
    }

    // A message the AI read that was already saved word for word (pasted twice): ask, don't add.
    // Typed quick entries ("450 swiggy") aren't checked: those really do repeat.
    let repeatOf: TransactionRecord | null = null
    if (t.route === "ai" && this.deps.transactions.findRepeat) {
      for (const { transaction } of payloads) {
        repeatOf = await this.deps.transactions.findRepeat(t.userId, {
          type: transaction.type,
          amount: transaction.amount,
          merchant: transaction.merchant,
          rawInput: t.message.text,
          date: new Date(transaction.date),
          days: 1,
          sameTextOnly: true,
        })
        if (repeatOf) break
      }
    }

    const saveNow =
      !repeatOf && t.sure && payloads.every(({ transaction }) => (options.explicit ? isComplete(transaction) : isClear(transaction)))
    const views: DraftView[] = []
    for (const payload of payloads) {
      views.push(
        saveNow
          ? await this.drafts.saveNow(t.userId, "CREATE_TRANSACTION", payload)
          : await this.drafts.propose(t.userId, "CREATE_TRANSACTION", payload),
      )
    }

    const first = views[0]?.transaction as TransactionFields | undefined
    if (repeatOf && views.length === 1 && first) {
      const when = await this.shortDay(t.userId, repeatOf.transactionDate)
      return this.withDrafts(t, replies.maybeRepeat(t.language, first.amount, repeatOf.merchant ?? first.merchant, when), views)
    }
    const content = !saveNow
      ? replies.checkThis(t.language, views.length)
      : views.length === 1 && first
        ? replies.saved(t.language, first.amount, first.merchant, first.type)
        : replies.savedMany(t.language, views.length)

    return this.withDrafts(t, content, views)
  }

  /** Edits and deletes always ask first, showing the matching transactions. */
  private async changeTransaction(t: Turn, u: Understanding, timeZone: string): Promise<Reply> {
    const target = u.target ?? { merchant: null, amount: null, date: null, latest: true }
    const latest = target.latest || (!target.merchant && !target.amount && !target.date)

    let candidates: TransactionSummary[]
    try {
      const dates = target.date
        ? resolveQueryDates({ dateFrom: target.date, dateTo: target.date, timeZone, now: new Date() })
        : {}
      const search = {
        userId: t.userId,
        ...(target.amount && { minAmount: target.amount, maxAmount: target.amount }),
        ...dates,
        sortBy: "DATE_DESC" as const,
        limit: latest ? 1 : 5,
      }
      let result = await this.deps.transactions.query({ ...search, ...(target.merchant && { merchant: target.merchant }) })
      // "salary edit karna hai": no merchant called Salary, but a category is.
      if (result.items.length === 0 && target.merchant) {
        const category = await this.deps.categories.byName(t.userId, target.merchant)
        if (category) result = await this.deps.transactions.query({ ...search, categoryId: category.id })
      }
      candidates = result.items.map(summarizeTransaction)
    } catch (error) {
      if (error instanceof TransactionQueryError) candidates = []
      else throw error
    }

    if (candidates.length === 0) return this.say(t, replies.noMatch(t.language))

    const changes = u.kind === "delete" ? {} : await this.transactionChanges(t.userId, u.changes)

    // An edit that doesn't say what to change: show the matches and ask. On the
    // web each one opens to edit; on Telegram the next message says the change.
    if (u.kind !== "delete" && Object.keys(changes).length === 0) {
      return {
        language: t.language,
        content: replies.whatToChange(t.language, t.message.channel),
        parts: [{ type: "transactions", items: candidates, total: candidates.length, hasMore: false }],
        route: t.route,
      }
    }

    const draft =
      u.kind === "delete"
        ? await this.drafts.propose(t.userId, "DELETE_TRANSACTION", { english: t.english, candidates })
        : await this.drafts.propose(t.userId, "UPDATE_TRANSACTION", { english: t.english, candidates, changes })

    return this.withDrafts(t, this.askLine(t, u.kind === "delete" ? "delete" : "edit", candidates.length), [draft])
  }

  private async transactionChanges(userId: string, raw: Understanding["changes"]): Promise<Partial<TransactionFields>> {
    if (!raw) return {}
    const changes: Partial<TransactionFields> = {}
    if (raw.type) changes.type = raw.type
    if (raw.amount) changes.amount = raw.amount
    if (raw.merchant) changes.merchant = raw.merchant
    if (raw.date) changes.date = middayUtc(raw.date).toISOString()
    if (raw.category) {
      const category = await this.deps.categories.byName(userId, raw.category)
      if (category) {
        changes.categoryId = category.id
        changes.category = category.name
      }
    }
    return changes
  }

  /* ---------- Budgets ---------- */

  /** Setting or changing a monthly limit is saved straight away; Undo puts the old one back. */
  private async setBudget(t: Turn, category: Category, amount: string | null): Promise<Reply> {
    const payload = { english: t.english, budget: { categoryId: category.id, category: category.name, amount: amount ?? "" } }
    if (!t.sure || !amount || !(Number(amount) > 0)) {
      return this.proposeOne(t, "SET_BUDGET", payload)
    }
    const view = await this.drafts.saveNow(t.userId, "SET_BUDGET", payload)
    return this.withDrafts(t, replies.budgetSet(t.language, category.name, amount, Boolean(view.previous)), [view])
  }

  private async deleteBudget(t: Turn, category: Category): Promise<Reply> {
    const candidates = (await this.deps.budgets.list(t.userId))
      .filter((budget) => budget.category.id === category.id)
      .map(summarizeBudget)
    if (candidates.length === 0) return this.say(t, replies.notFound(t.language, `a ${category.name} budget`))
    return this.proposeOne(t, "DELETE_BUDGET", { english: t.english, candidates }, "delete")
  }

  /* ---------- Goals ---------- */

  private async createGoal(t: Turn, goal: Understanding["goal"] | null): Promise<Reply> {
    const name = goal?.name ?? null
    const targetAmount = goal?.amount ?? null
    const payload = { english: t.english, goal: { name, targetAmount, targetDate: goal?.date ?? null } }
    if (!t.sure || !name || !targetAmount) return this.proposeOne(t, "CREATE_GOAL", payload)
    const view = await this.drafts.saveNow(t.userId, "CREATE_GOAL", payload)
    return this.withDrafts(t, replies.goalCreated(t.language, name, targetAmount), [view])
  }

  /** Goal edits and deletes ask first. */
  private async changeGoal(t: Turn, kind: "edit" | "delete", goal: Understanding["goal"] | null): Promise<Reply> {
    const candidates = await this.matchGoals(t.userId, goal?.name ?? null)
    if (candidates.length === 0) return this.say(t, replies.notFound(t.language, goal?.name ? `a goal called “${goal.name}”` : "that goal"))

    if (kind === "delete") {
      return this.proposeOne(t, "DELETE_GOAL", { english: t.english, candidates }, "delete", candidates.length)
    }
    const changes: UpdateGoalPayload["changes"] = {
      ...(goal?.rename && { name: goal.rename }),
      ...(goal?.amount && { targetAmount: goal.amount }),
      ...(goal?.date && { targetDate: goal.date }),
      ...(goal?.status && { status: goal.status }),
    }
    return this.proposeOne(t, "UPDATE_GOAL", { english: t.english, candidates, changes }, "edit", candidates.length)
  }

  /** Money towards a goal is saved straight away when it's clear which goal. */
  private async addSaving(t: Turn, saving: Understanding["saving"] | null): Promise<Reply> {
    const candidates = await this.matchGoals(t.userId, saving?.goal ?? null)
    if (candidates.length === 0) {
      return this.say(t, replies.notFound(t.language, saving?.goal ? `a goal called “${saving.goal}”` : "a goal to add this to"))
    }
    const amount = saving?.amount ?? null
    const payload = { english: t.english, candidates, saving: { amount, note: saving?.note ?? null } }
    const clear = candidates.length === 1 && amount !== null && Number(amount) > 0 && Number(amount) <= AUTO_SAVE_LIMIT
    if (!t.sure || !clear) return this.proposeOne(t, "ADD_SAVING", payload, "add", candidates.length)
    const view = await this.drafts.saveNow(t.userId, "ADD_SAVING", payload)
    return this.withDrafts(t, replies.savingAdded(t.language, amount!, candidates[0]!.name), [view])
  }

  /** Goals whose name contains the query, active ones first. With no name, the only active goal. */
  private async matchGoals(userId: string, name: string | null): Promise<GoalSummary[]> {
    const goals = await this.deps.goals.list(userId)
    const open = (list: GoalRecord[]) => {
      const active = list.filter((goal) => goal.status !== "ARCHIVED")
      return active.length > 0 ? active : list
    }
    if (!name) {
      const active = goals.filter((goal) => goal.status === "ACTIVE")
      return active.length === 1 ? active.map(summarizeGoal) : open(goals).map(summarizeGoal)
    }
    const needle = name.trim().toLowerCase()
    return open(goals.filter((goal) => goal.name.toLowerCase().includes(needle) || needle.includes(goal.name.toLowerCase()))).map(summarizeGoal)
  }

  /* ---------- Recurring payments ---------- */

  private async createRecurring(t: Turn, r: NonNullable<Understanding["recurring"]>, start: Date): Promise<Reply> {
    const { merchant, category: inferred } = await this.deps.categories.categorize(t.userId, r.name, r.type)
    const named = r.category ? await this.deps.categories.byName(t.userId, r.category) : null
    const category = named ?? inferred
    const startDay = r.start ? start : middayUtc(dayInZone(start, await this.deps.timeZone(t.userId)))
    const endDay = r.end ? middayUtc(r.end) : r.payments ? lastPayment(startDay, r.frequency, r.payments) : null
    const payload = {
      english: t.english,
      recurring: {
        type: r.type,
        amount: r.amount,
        merchant,
        categoryId: category?.id ?? null,
        category: category?.name ?? null,
        frequency: r.frequency,
        startDate: startDay.toISOString(),
        endDate: endDay?.toISOString() ?? null,
      },
    }
    const clear = t.sure && merchant !== null && r.amount !== null && Number(r.amount) > 0 && Number(r.amount) <= AUTO_SAVE_LIMIT * 10
    if (!clear) return this.proposeOne(t, "CREATE_RECURRING", payload)
    const view = await this.drafts.saveNow(t.userId, "CREATE_RECURRING", payload)
    return this.withDrafts(t, replies.recurringCreated(t.language, merchant!), [view])
  }

  /** Pausing and resuming one clear match is saved (with Undo); other changes and deletes ask. */
  private async changeRecurring(t: Turn, kind: "edit" | "delete", r: NonNullable<Understanding["recurring"]>): Promise<Reply> {
    const records = await this.deps.recurring.list(t.userId)
    const pausing = kind === "edit" && r.active !== null && r.active !== undefined && !r.amount && !r.start && !r.end && !r.payments
    const pool = pausing ? records.filter((record) => record.isActive !== r.active) : records
    const candidates = matchRecurring(pool, r.name).map(summarizeRecurring)
    if (candidates.length === 0) {
      return this.say(t, replies.notFound(t.language, r.name ? `a repeating payment called “${r.name}”` : "that repeating payment"))
    }

    if (kind === "delete") {
      return this.proposeOne(t, "DELETE_RECURRING", { english: t.english, candidates }, "delete", candidates.length)
    }

    // "12 EMIs left": counted from the next payment, so only for one clear match.
    const only = candidates.length === 1 ? candidates[0]! : null
    const end = r.end
      ? middayUtc(r.end)
      : r.payments && only
        ? lastPayment(r.start ? middayUtc(r.start) : new Date(only.nextRunDate), only.frequency, r.payments)
        : null
    const changes = {
      ...(r.amount && { amount: r.amount }),
      ...(r.active !== null && r.active !== undefined && { isActive: r.active }),
      ...(r.start && { nextRunDate: middayUtc(r.start).toISOString() }),
      ...(end && { endDate: end.toISOString() }),
    }
    const payload = { english: t.english, candidates, changes }
    if (pausing && t.sure && candidates.length === 1) {
      const view = await this.drafts.saveNow(t.userId, "UPDATE_RECURRING", payload)
      return this.withDrafts(t, replies.recurringPaused(t.language, candidates[0]!.merchant ?? r.name ?? "", Boolean(r.active)), [view])
    }
    return this.proposeOne(t, "UPDATE_RECURRING", payload, "edit", candidates.length)
  }

  /* ---------- Merchant rules ---------- */

  private async setRule(t: Turn, merchant: string, categoryName: string | null): Promise<Reply> {
    if (!categoryName) return this.say(t, replies.needCategory(t.language, merchant))
    const category = await this.deps.categories.byName(t.userId, categoryName)
    if (!category) return this.say(t, replies.unknownCategory(t.language, categoryName))
    const payload = { english: t.english, rule: { merchant, categoryId: category.id, category: category.name } }
    if (!t.sure) return this.proposeOne(t, "SET_RULE", payload)
    const view = await this.drafts.saveNow(t.userId, "SET_RULE", payload)
    const rule = view.rule as { merchant: string; category: string }
    return this.withDrafts(t, replies.ruleSet(t.language, rule.merchant, rule.category), [view])
  }

  /* ---------- Categories ---------- */

  /** Makes one of the user's own categories; its icon and colour are picked from the name. */
  private async createCategory(t: Turn, rawName: string): Promise<Reply> {
    const name = cleanCategoryName(rawName)
    if (!name) return this.say(t, replies.categoryNeedsName(t.language))
    const existing = await this.deps.categories.byName(t.userId, name)
    if (existing) return this.say(t, replies.categoryExists(t.language, existing.name))
    try {
      const view = await this.drafts.saveNow(t.userId, "CREATE_CATEGORY", { english: t.english, category: { name } })
      const made = view.category as { name: string }
      return this.withDrafts(t, replies.categoryMade(t.language, made.name), [view])
    } catch (error) {
      if (error instanceof CategoryNameError || error instanceof CategoryLimitError) return this.say(t, error.message)
      throw error
    }
  }

  private async listCategories(t: Turn): Promise<Reply> {
    const own = (await this.deps.categories.list(t.userId)).filter((category) => category.userId).map((category) => category.name)
    return this.say(t, replies.categoryList(t.language, own))
  }

  private async deleteRule(t: Turn, merchant: string): Promise<Reply> {
    const key = patternKey(merchant)
    const candidates = (await this.deps.rules.list(t.userId))
      .map(summarizeRule)
      .filter((rule) => rule.id === key || rule.id.includes(key) || key.includes(rule.id))
    if (candidates.length === 0) return this.say(t, replies.notFound(t.language, `a rule for ${merchant}`))
    return this.proposeOne(t, "DELETE_RULE", { english: t.english, candidates }, "delete", candidates.length)
  }

  /* ---------- Questions ---------- */

  /** Answers come from the database; the AI only chose what to look up. */
  private async answer(t: Turn, q: Question): Promise<Reply> {
    switch (q.topic) {
      case "summary":
        return this.summary(t)
      case "transactions":
        return this.transactions(t, q)
      case "budgets": {
        const category = q.category ? await this.deps.categories.byName(t.userId, q.category) : null
        const items = (await this.deps.budgets.list(t.userId))
          .filter((budget) => !category || budget.category.id === category.id)
          .map(summarizeBudget)
        if (category && items.length === 0) return this.say(t, replies.notFound(t.language, `a ${category.name} budget`))
        return this.listed(t, "budgets", { type: "budgets", items })
      }
      case "goals": {
        const items = q.goal
          ? await this.matchGoals(t.userId, q.goal)
          : (await this.deps.goals.list(t.userId)).filter((goal) => goal.status !== "ARCHIVED").map(summarizeGoal)
        if (q.goal && items.length === 0) return this.say(t, replies.notFound(t.language, `a goal called “${q.goal}”`))
        return this.listed(t, "goals", { type: "goals", items })
      }
      case "recurring": {
        const records = await this.deps.recurring.list(t.userId)
        if (!q.merchant) return this.listed(t, "recurring", { type: "recurring", items: records.map(summarizeRecurring) })
        // "When will my car EMI complete?": that one, with when it ends.
        const named = matchRecurring(records, q.merchant)
        if (named.length === 0) {
          return this.say(t, replies.notFound(t.language, `a repeating payment called “${q.merchant}”`))
        }
        const items = named.map(summarizeRecurring)
        if (named.length > 1) return this.listed(t, "recurring", { type: "recurring", items })
        const content = await this.whenItEnds(t, named[0]!)
        return { language: t.language, content, parts: [{ type: "recurring", items }], route: t.route }
      }
      case "rules": {
        const items = (await this.deps.rules.list(t.userId)).map(summarizeRule)
        return this.listed(t, "rules", { type: "rules", items })
      }
      case "insights": {
        const items = (await this.deps.insights(t.userId)).map(({ type, title, description }) => ({ type, title, description }))
        return this.listed(t, "insights", { type: "insights", items })
      }
    }
  }

  private listed(
    t: Turn,
    topic: "budgets" | "goals" | "recurring" | "rules" | "insights",
    part: Extract<StoredPart, { type: typeof topic }>,
  ): Reply {
    const count = part.items.length
    const content = count > 0 ? replies.listLine(t.language, part) : replies.list(t.language, topic, 0)
    return { language: t.language, content, parts: count > 0 ? [part] : [], route: t.route }
  }

  private async summary(t: Turn): Promise<Reply> {
    const timeZone = await this.deps.timeZone(t.userId)
    const [year, month] = dayInZone(t.message.sentAt, timeZone).split("-").map(Number) as [number, number]
    const [summary, totals] = await Promise.all([
      this.deps.summary(t.userId, year, month),
      this.deps.categoryTotals(t.userId, year, month),
    ])
    const categories = totals
      .map((total) => ({ name: total.categoryName, amount: total.amount.toString() }))
      .filter((total) => Number(total.amount) > 0)
      .sort((a, b) => Number(b.amount) - Number(a.amount))
      .slice(0, 5)
    return {
      language: t.language,
      content: replies.summary(t.language),
      parts: [
        {
          type: "summary",
          year,
          month,
          income: summary.income.toString(),
          expenses: summary.expenses.toString(),
          transfers: summary.transfers.toString(),
          netSavings: summary.netSavings.toString(),
          categories,
        },
      ],
      route: t.route,
    }
  }

  private async transactions(t: Turn, q: Question): Promise<Reply> {
    const timeZone = await this.deps.timeZone(t.userId)
    const categoryId = q.category ? (await this.deps.categories.byName(t.userId, q.category))?.id : undefined

    try {
      const dates = resolveQueryDates({ dateFrom: q.dateFrom, dateTo: q.dateTo, timeZone, now: t.message.sentAt })
      // Dates are fixed here, as absolute times: "Show more" tomorrow still means this list's "today".
      const query: TransactionsQuery = {
        ...(q.merchant && { merchant: q.merchant }),
        ...(categoryId && { categoryId }),
        ...(q.type && { type: q.type }),
        ...(dates.dateFrom && { dateFrom: dates.dateFrom.toISOString() }),
        ...(dates.dateTo && { dateTo: dates.dateTo.toISOString() }),
        ...(q.minAmount && { minAmount: String(q.minAmount) }),
        ...(q.maxAmount && { maxAmount: String(q.maxAmount) }),
        sortBy: q.sortBy ?? "DATE_DESC",
      }
      const result = await this.deps.transactions.query({ userId: t.userId, ...fromQuery(query), limit: q.limit ?? LIST_ROWS })
      return {
        language: t.language,
        content:
          result.items.length > 0 && (q.type || isPeriod(q.dateFrom) || t.route === "command")
            ? replies.transactionsLine(t.language, {
                total: result.total,
                shown: result.items.length,
                type: q.type ?? null,
                period: isPeriod(q.dateFrom) ? q.dateFrom : null,
                filter: q.category ?? q.merchant ?? null,
              })
            : replies.transactions(t.language, result.items.length),
        parts:
          result.items.length > 0
            ? [{ type: "transactions", items: result.items.map(summarizeTransaction), total: result.total, hasMore: result.hasMore, query }]
            : [],
        route: t.route,
      }
    } catch (error) {
      if (error instanceof TransactionQueryError || error instanceof RangeError || (error instanceof Error && /date/i.test(error.message))) {
        return this.say(t, replies.badDate(t.language))
      }
      throw error
    }
  }

  /* ---------- Commands and bank SMS ---------- */

  /** "/expenses food last month", "/goals", "/help": answered straight from the data. */
  private async slash(t: Turn, command: SlashCommand): Promise<Reply> {
    switch (command.kind) {
      case "help":
        return this.say(t, replies.help(t.language, SLASH_HELP))
      case "unknown":
        return this.say(t, replies.unknownCommand(t.language, command.name))
      case "topic":
        // A question after the command ("/subscriptions which costs most?") is read like
        // any message, with the command as its subject.
        if (command.query) {
          return this.respond(t.userId, { ...t.message, text: `About my ${TOPIC_WORDS[command.topic]}: ${command.query}` })
        }
        return this.answer(t, { topic: command.topic })
      case "category":
        return command.name === null ? this.listCategories(t) : this.createCategory(t, command.name)
      case "add": {
        // Typed on purpose: saved at any amount. Without a name, an expense or transfer asks for one; income doesn't.
        return this.addTransactions(
          t,
          [{ type: command.type, amount: command.amount, merchant: command.name, date: t.message.sentAt, note: null }],
          { explicit: true },
        )
      }
      case "transactions": {
        const category = command.filter ? await this.deps.categories.byName(t.userId, command.filter) : null
        return this.transactions(t, {
          topic: "transactions",
          type: command.type,
          dateFrom: command.period,
          ...(category ? { category: category.name } : command.filter ? { merchant: command.filter } : {}),
        })
      }
    }
  }

  private async command(t: Turn): Promise<Reply> {
    const command = parseCommand(t.message.text)

    switch (command.type) {
      case "EXPENSE":
      case "INCOME":
      case "TRANSFER":
        return this.addTransactions(t, [
          { type: command.type, amount: command.amount, merchant: command.merchant, date: t.message.sentAt, note: null },
        ])
      case "SUMMARY":
        return this.answer(t, { topic: "summary" })
      case "TRANSACTIONS":
        return this.answer(t, { topic: "transactions" })
      case "INSIGHTS":
        return this.answer(t, { topic: "insights" })
      case "GOALS":
        return this.answer(t, { topic: "goals" })
      case "GOAL":
        return this.answer(t, { topic: "goals", goal: command.name })
      case "START":
        return this.say(t, replies.welcome(t.language))
      default:
        return this.say(t, replies.notUnderstood(t.language))
    }
  }

  private async bankSms(t: Turn, parsed: NonNullable<ReturnType<typeof parseBankSms>>): Promise<Reply> {
    const english: Turn = { ...t, language: "ENGLISH" }
    const result = await this.saveSms(t, parsed)
    if (result === null) return this.say(english, replies.notUnderstood("ENGLISH"))
    if (result === "duplicate") return this.say(english, replies.alreadyRecorded("ENGLISH"))
    const saved = result.view.transaction as TransactionFields
    if (result.repeatOf) {
      const when = await this.shortDay(t.userId, result.repeatOf.transactionDate)
      return this.withDrafts(english, replies.maybeRepeat("ENGLISH", saved.amount, result.repeatOf.merchant ?? saved.merchant, when), [result.view])
    }
    return this.withDrafts(english, replies.saved("ENGLISH", saved.amount, saved.merchant, saved.type), [result.view])
  }

  /** Several bank messages pasted at once: each saved on its own card, repeats skipped. */
  private async bankSmsBatch(t: Turn, batch: NonNullable<ReturnType<typeof parseBankSmsBatch>>): Promise<Reply> {
    const english: Turn = { ...t, language: "ENGLISH" }
    const views: DraftView[] = []
    let duplicates = 0
    let unread = batch.skipped
    let repeats = 0
    for (const parsed of batch.parsed) {
      const result = await this.saveSms(t, parsed)
      if (result === "duplicate") duplicates++
      else if (result === null) unread++
      else {
        views.push(result.view)
        if (result.repeatOf) repeats++
      }
    }
    const saved = replies.smsBatch("ENGLISH", views.length - repeats, duplicates, unread)
    const content = repeats > 0 ? `${saved} ${replies.repeatsInBatch("ENGLISH", repeats)}` : saved
    return views.length > 0 ? this.withDrafts(english, content, views) : this.say(english, content)
  }

  /**
   * Saves one bank message, or says it was already saved (same UPI reference)
   * or unreadable. One that looks like a payment already saved (same amount and
   * payee within a day, or the same text) isn't saved: it waits as a card.
   */
  private async saveSms(
    t: Turn,
    parsed: NonNullable<ReturnType<typeof parseBankSms>>,
  ): Promise<{ view: DraftView; repeatOf?: TransactionRecord } | "duplicate" | null> {
    const normalized = normalizeParsedBankTransaction(parsed)
    if (!normalized) return null

    if (normalized.reference && (await this.deps.transactions.hasBankReference(t.userId, normalized.reference))) {
      return "duplicate"
    }

    const { merchant, category } = await this.deps.categories.categorize(t.userId, normalized.merchant, normalized.type)
    const date = normalized.transactionDate ?? t.message.sentAt
    const repeatOf =
      (await this.deps.transactions.findRepeat?.(t.userId, {
        type: normalized.type,
        amount: normalized.amount,
        merchant,
        rawInput: normalized.rawInput,
        date,
        days: 1,
      })) ?? null
    const payload = {
      english: null,
      source: { channel: t.message.channel, messageId: t.message.messageId, rawInput: normalized.rawInput },
      transaction: {
        type: normalized.type,
        amount: normalized.amount,
        merchant,
        categoryId: category?.id ?? null,
        category: category?.name ?? null,
        date: date.toISOString(),
        note: null,
      },
    }
    if (repeatOf) return { view: await this.drafts.propose(t.userId, "CREATE_TRANSACTION", payload), repeatOf }
    return { view: await this.drafts.saveNow(t.userId, "CREATE_TRANSACTION", payload) }
  }

  /** "8 Dec", in the person's own time zone. */
  /**
   * Repeating payments whose day has come: one "Did you pay it?" card each, in
   * one message. Nothing is recorded until the user says Paid. A payment that
   * already has an open card isn't asked about again.
   */
  async dueReminders(userId: string, now = new Date()): Promise<Reply | null> {
    const timeZone = await this.deps.timeZone(userId)
    const today = dayInZone(now, timeZone)
    const due = (await this.deps.recurring.list(userId)).filter(
      (record) => record.isActive && dayInZone(record.nextRunDate, timeZone) <= today,
    )
    if (due.length === 0) return null

    const open = await this.deps.prisma.chatDraft.findMany({
      where: { userId, kind: "RECURRING_DUE", status: "PROPOSED" },
      select: { payload: true },
    })
    const asked = new Set(open.map((row) => (row.payload as RecurringDuePayload).recurring.id))
    const fresh = due.filter((record) => !asked.has(record.id)).slice(0, 5)
    if (fresh.length === 0) return null

    const views: DraftView[] = []
    for (const record of fresh) {
      views.push(
        await this.drafts.propose(userId, "RECURRING_DUE", {
          english: null,
          recurring: { ...summarizeRecurring(record), categoryId: record.category?.id ?? null },
          due: record.nextRunDate.toISOString(),
        }),
      )
    }
    const language = "ENGLISH" as const
    const first = fresh[0]!
    const when = dayInZone(first.nextRunDate, timeZone) === today ? "today" : `on ${await this.shortDay(userId, first.nextRunDate)}`
    const content =
      fresh.length === 1
        ? replies.recurringDue(language, first.amount.toString(), first.merchant, when)
        : replies.recurringsDue(language, fresh.length)
    return { language, content, parts: [{ type: "drafts", draftIds: views.map((view) => view.id) }], route: "quick" }
  }

  /** When one repeating payment ends: its last date, how many are left and how much. */
  private async whenItEnds(t: Turn, record: RecurringRecord): Promise<string> {
    const name = record.merchant ?? record.category?.name ?? "It"
    if (!record.endDate) return replies.recurringNoEnd(t.language, name)
    const timeZone = await this.deps.timeZone(t.userId)
    const last = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone }).format(record.endDate)
    if (!record.isActive && record.nextRunDate.getTime() >= record.endDate.getTime()) return replies.recurringEnded(t.language, name, last)
    const left = paymentsBetween(record.nextRunDate, record.endDate, record.frequency)
    return replies.recurringEnds(t.language, name, last, left, formatInr(Number(record.amount.toString()) * left))
  }

  private async shortDay(userId: string, date: Date): Promise<string> {
    const timeZone = await this.deps.timeZone(userId)
    return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone }).format(date)
  }

  /* ---------- Photos ---------- */

  /**
   * A receipt or a UPI screenshot. One model call reads it; each payment it
   * shows becomes a confirm card (a misread amount should cost a tap, not a
   * wrong record). Payments already saved, by UPI reference, are skipped.
   */
  /** The next page of a list Milo showed: same filters, starting after what's already shown. */
  async moreTransactions(
    userId: string,
    query: TransactionsQuery,
    offset: number,
    limit = LIST_ROWS,
  ): Promise<{ items: TransactionSummary[]; total: number; hasMore: boolean }> {
    const result = await this.deps.transactions.query({ userId, ...fromQuery(query), limit, offset })
    return { items: result.items.map(summarizeTransaction), total: result.total, hasMore: result.hasMore }
  }

  async readPhoto(userId: string, message: InboundMessage, photo: PhotoInput): Promise<Reply> {
    const caption = message.text.trim() || null
    const language = caption ? detectLanguage(caption) : "ENGLISH"
    const t: Turn = { userId, message, language, english: null, sure: false, route: "ai" }
    const photos = this.deps.photos
    if (!photos) return this.say(t, replies.photosOff(language))

    const allowance = this.deps.allowance
    if (allowance) {
      const taken = await allowance.take(userId, "photo")
      if (!taken.ok) return this.say({ ...t, route: "limit" }, replies.photoLimit(language, taken.limit))
    }

    const today = dayInZone(message.sentAt, await this.deps.timeZone(userId))
    // A failure is thrown, not answered: the route logs it and the app offers Retry with the same photo.
    let reading: Awaited<ReturnType<typeof photos.read>>
    try {
      reading = await withAiContext({ userId, feature: "PHOTO" }, () => photos.read(photo, { today, caption }))
    } catch (error) {
      await allowance?.giveBack(userId, "photo")
      throw error
    }
    if (reading.kind === "none") return this.say(t, replies.notAPayment(language))

    const views: DraftView[] = []
    let duplicates = 0
    for (const item of reading.items) {
      if (item.reference && (await this.deps.transactions.hasBankReference(userId, item.reference))) {
        duplicates++
        continue
      }
      const { merchant, category } = await this.deps.categories.categorize(userId, item.merchant, item.type)
      // A date in the future is a misread: fall back to when the photo was sent.
      const day = item.date && item.date < today ? item.date : null
      views.push(
        await this.drafts.propose(userId, "CREATE_TRANSACTION", {
          english: describePhoto(item),
          source: { channel: message.channel, messageId: message.messageId, rawInput: photoRawInput(item) },
          transaction: {
            type: item.type,
            amount: item.amount,
            merchant,
            categoryId: category?.id ?? null,
            category: category?.name ?? null,
            date: (day ? middayUtc(day) : message.sentAt).toISOString(),
            note: item.note,
          },
        }),
      )
    }

    if (views.length === 0) return this.say(t, replies.alreadyRecorded(language))
    return this.withDrafts(t, replies.photoRead(language, views.length, duplicates), views)
  }

  /* ---------- Small pieces ---------- */

  private say(t: Turn, content: string): Reply {
    return { language: t.language, content, parts: [], route: t.route }
  }

  private withDrafts(t: Turn, content: string, views: DraftView[]): Reply {
    return { language: t.language, content, parts: [{ type: "drafts", draftIds: views.map((view) => view.id) }], route: t.route }
  }

  private async proposeOne(
    t: Turn,
    kind: DraftKind,
    payload: Parameters<ChatDrafts["propose"]>[2],
    action: "add" | "edit" | "delete" = "add",
    candidates = 1,
  ): Promise<Reply> {
    const view = await this.drafts.propose(t.userId, kind, payload)
    return this.withDrafts(t, this.askLine(t, action, candidates), [view])
  }

  private askLine(t: Turn, action: "add" | "edit" | "delete", candidates: number): string {
    if (candidates > 1) return replies.whichOne(t.language)
    if (action === "delete") return replies.confirmDelete(t.language)
    if (action === "edit") return replies.confirmEdit(t.language)
    return replies.checkThis(t.language, 1)
  }
}

/** The date of the last of `count` payments, the first on `first`. */
export function lastPayment(first: Date, frequency: RecurringRecord["frequency"], count: number): Date {
  let date = first
  for (let i = 1; i < count; i++) date = calculateNextRunDate(date, frequency)
  return date
}

/** Payments from `next` up to and including `end`. */
export function paymentsBetween(next: Date, end: Date, frequency: RecurringRecord["frequency"]): number {
  let count = 0
  for (let date = next; date.getTime() <= end.getTime() && count < 1200; date = calculateNextRunDate(date, frequency)) count++
  return count
}

function matchRecurring(records: RecurringRecord[], name: string | null): RecurringRecord[] {
  if (!name) return records.length === 1 ? records : []
  const needle = name.trim().toLowerCase()
  return records.filter((record) => {
    const merchant = record.merchant?.toLowerCase() ?? ""
    const category = record.category?.name.toLowerCase() ?? ""
    return merchant.includes(needle) || needle.includes(merchant || "\u0000") || category === needle
  })
}

/** Everything a typed command needs: an amount, and a name unless it's income. */
function isComplete(transaction: TransactionFields): boolean {
  return Number(transaction.amount) > 0 && (transaction.merchant !== null || transaction.type === "INCOME")
}

function isClear(transaction: TransactionFields): boolean {
  const amount = Number(transaction.amount)
  return amount > 0 && amount <= AUTO_SAVE_LIMIT && transaction.merchant !== null
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000)
}

/** A calendar date as midday UTC, which is the same date in every Indian and nearby time zone. */
function middayUtc(day: string): Date {
  return new Date(`${day}T12:00:00.000Z`)
}

export function dayInZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date)
}

const PERIODS = new Set<string>(["today", "yesterday", "this_week", "last_7_days", "this_month", "last_month"])

function isPeriod(value: string | null | undefined): value is Period {
  return typeof value === "string" && PERIODS.has(value)
}

/** How a photo was read, in a line: "Paid ₹450 to Swiggy". */
function describePhoto(item: PhotoPayment): string {
  const amount = formatInr(item.amount)
  if (item.type === "INCOME") return `Received ${amount}${item.merchant ? ` from ${item.merchant}` : ""}`
  if (item.type === "TRANSFER") return `Moved ${amount}${item.merchant ? ` to ${item.merchant}` : ""}`
  return `Paid ${amount}${item.merchant ? ` to ${item.merchant}` : ""}`
}

/**
 * What's kept as the record's raw input. Written the way a bank SMS reads, so
 * the reference check that stops a pasted SMS being saved twice also catches
 * the same payment arriving once as a photo and once as an SMS.
 */
function photoRawInput(item: PhotoPayment): string {
  const ref = item.reference ? ` UPI Ref: ${item.reference}` : ""
  const who = item.merchant ? (item.type === "INCOME" ? ` from ${item.merchant}` : ` to ${item.merchant}`) : ""
  return `Photo: ${item.type === "INCOME" ? "received" : "paid"} ₹${item.amount}${who}.${ref}`
}

/** A transactions list's filters, as stored with the list and sent back for its next page. */
export type TransactionsQuery = {
  merchant?: string
  categoryId?: string
  type?: "EXPENSE" | "INCOME" | "TRANSFER"
  /** ISO times. */
  dateFrom?: string
  dateTo?: string
  minAmount?: string
  maxAmount?: string
  sortBy: TransactionQuerySort
}

function fromQuery(query: TransactionsQuery) {
  return {
    ...(query.merchant && { merchant: query.merchant }),
    ...(query.categoryId && { categoryId: query.categoryId }),
    ...(query.type && { type: query.type }),
    ...(query.dateFrom && { dateFrom: new Date(query.dateFrom) }),
    ...(query.dateTo && { dateTo: new Date(query.dateTo) }),
    ...(query.minAmount && { minAmount: query.minAmount }),
    ...(query.maxAmount && { maxAmount: query.maxAmount }),
    sortBy: query.sortBy,
  }
}

/** Which line of the AI bill a message belongs to. */
function featureOf(message: InboundMessage): "CHAT" | "TELEGRAM" {
  return message.channel === "TELEGRAM" ? "TELEGRAM" : "CHAT"
}
