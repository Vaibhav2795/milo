import { patternKey } from "../merchant-rules/merchant-rule.service.js"
import { calculateNextRunDate } from "../recurring-transactions/recurring-transaction.schedule.js"
import type {
  AssistantDeps,
  BudgetRecord,
  Category,
  GoalRecord,
  RecurringRecord,
  RuleRecord,
  TransactionRecord,
} from "./deps.js"
import { ChooseOneError, DraftConflictError, InvalidDraftError } from "./draft-errors.js"
import type { ConfirmInput, DraftChanges } from "./drafts.js"

/**
 * Every kind of change Milo can make from chat, and how to apply and take
 * back each one. Payloads are stored as JSON on the draft and shown on cards.
 */

export type TransactionKind = "EXPENSE" | "INCOME" | "TRANSFER"
export type Frequency = RecurringRecord["frequency"]

/* ---------- What cards show ---------- */

export type TransactionSummary = {
  id: string
  type: TransactionKind
  amount: string
  merchant: string | null
  category: string | null
  date: string
}

export type TransactionFields = {
  type: TransactionKind
  amount: string
  merchant: string | null
  categoryId: string | null
  category: string | null
  date: string
  note: string | null
}

export type BudgetSummary = { id: string; category: string; amount: string; spent: string; percentage: number }

export type GoalSummary = {
  id: string
  name: string
  targetAmount: string
  saved: string
  percentage: number
  targetDate: string | null
  status: GoalRecord["status"]
}

export type RecurringSummary = {
  id: string
  type: TransactionKind
  amount: string
  merchant: string | null
  category: string | null
  frequency: Frequency
  nextRunDate: string
  /** The last payment's date, or null when it repeats with no end. */
  endDate: string | null
  isActive: boolean
}

export type RuleSummary = { id: string; merchant: string; category: string }

type Source = { channel: "WEB" | "TELEGRAM"; messageId: string; rawInput: string }
type Base = { english: string | null }

export type CreateTransactionPayload = Base & { transaction: TransactionFields; source: Source }
export type UpdateTransactionPayload = Base & { candidates: TransactionSummary[]; changes: Partial<TransactionFields> }
export type DeleteTransactionPayload = Base & { candidates: TransactionSummary[] }
export type SetBudgetPayload = Base & {
  budget: { categoryId: string; category: string; amount: string }
  /** The budget before this change, so Undo can put it back. Null when it's new. */
  previous?: { budgetId: string; amount: string } | null
  result?: BudgetSummary
}
export type DeleteBudgetPayload = Base & { candidates: BudgetSummary[] }
export type CreateGoalPayload = Base & {
  goal: { name: string | null; targetAmount: string | null; targetDate: string | null }
  result?: GoalSummary
}
export type UpdateGoalPayload = Base & {
  candidates: GoalSummary[]
  changes: { name?: string; targetAmount?: string; targetDate?: string | null; status?: GoalRecord["status"] }
}
export type DeleteGoalPayload = Base & { candidates: GoalSummary[] }
export type AddSavingPayload = Base & {
  candidates: GoalSummary[]
  saving: { amount: string | null; note: string | null }
  result?: { goalId: string; savingId: string }
}
export type RecurringFields = {
  type: TransactionKind
  amount: string | null
  merchant: string | null
  categoryId: string | null
  category: string | null
  frequency: Frequency
  startDate: string
  /** The last payment's date ("60 EMIs", "till March 2028"), or null. */
  endDate?: string | null
}
export type CreateRecurringPayload = Base & { recurring: RecurringFields; result?: RecurringSummary }
export type UpdateRecurringPayload = Base & {
  candidates: RecurringSummary[]
  changes: { amount?: string; isActive?: boolean; nextRunDate?: string; endDate?: string | null }
  previous?: { amount: string; isActive: boolean; nextRunDate: string; endDate?: string | null }
}
export type DeleteRecurringPayload = Base & { candidates: RecurringSummary[] }
/**
 * A repeating payment's day came: did the user pay it? Paid records the
 * transaction (amount and date can be changed first); Not paid skips this one.
 * Either way the payment moves on to its next date.
 */
export type RecurringDuePayload = Base & {
  recurring: RecurringSummary & { categoryId: string | null }
  /** The day it was due. */
  due: string
  /** What was recorded, once paid. */
  paid?: { amount: string; date: string }
}
export type SetRulePayload = Base & {
  rule: { merchant: string; categoryId: string; category: string }
  previous?: { categoryId: string; category: string } | null
}
export type DeleteRulePayload = Base & { candidates: RuleSummary[] }
/** A category the user made. `id`, `glyph` and `tone` are filled in once it exists. */
export type CreateCategoryPayload = Base & {
  category: { name: string; id?: string; glyph?: string | null; tone?: string | null }
}

export type PayloadByKind = {
  CREATE_TRANSACTION: CreateTransactionPayload
  UPDATE_TRANSACTION: UpdateTransactionPayload
  DELETE_TRANSACTION: DeleteTransactionPayload
  SET_BUDGET: SetBudgetPayload
  DELETE_BUDGET: DeleteBudgetPayload
  CREATE_GOAL: CreateGoalPayload
  UPDATE_GOAL: UpdateGoalPayload
  DELETE_GOAL: DeleteGoalPayload
  ADD_SAVING: AddSavingPayload
  CREATE_RECURRING: CreateRecurringPayload
  UPDATE_RECURRING: UpdateRecurringPayload
  DELETE_RECURRING: DeleteRecurringPayload
  SET_RULE: SetRulePayload
  DELETE_RULE: DeleteRulePayload
  CREATE_CATEGORY: CreateCategoryPayload
  RECURRING_DUE: RecurringDuePayload
}

export type DraftKind = keyof PayloadByKind
export type DraftPayload = PayloadByKind[DraftKind]

type Applied<P> = { payload: P; transactionId?: string | null }

type Handler<P> = {
  apply(deps: AssistantDeps, userId: string, payload: P, input: ConfirmInput): Promise<Applied<P>>
  /** Present only for changes that can be taken back after saving. */
  undo?(deps: AssistantDeps, userId: string, payload: P, transactionId: string | null): Promise<void>
  /** Runs when the card is dismissed, for kinds where saying no is itself an answer. */
  discard?(deps: AssistantDeps, userId: string, payload: P): Promise<void>
}

/* ---------- Summaries ---------- */

export function summarizeTransaction(transaction: TransactionRecord): TransactionSummary {
  return {
    id: transaction.id,
    type: transaction.type,
    amount: transaction.amount.toString(),
    merchant: transaction.merchant,
    category: transaction.category?.name ?? null,
    date: transaction.transactionDate.toISOString(),
  }
}

export function summarizeBudget(budget: BudgetRecord): BudgetSummary {
  return {
    id: budget.id,
    category: budget.category.name,
    amount: budget.amount,
    spent: budget.spent,
    percentage: budget.percentage,
  }
}

export function summarizeGoal(goal: GoalRecord): GoalSummary {
  return {
    id: goal.id,
    name: goal.name,
    targetAmount: goal.targetAmount.toString(),
    saved: goal.contributedAmount,
    percentage: goal.progressPercentage,
    targetDate: goal.targetDate ? goal.targetDate.toISOString() : null,
    status: goal.status,
  }
}

export function summarizeRecurring(record: RecurringRecord): RecurringSummary {
  return {
    id: record.id,
    type: record.type,
    amount: record.amount.toString(),
    merchant: record.merchant,
    category: record.category?.name ?? null,
    frequency: record.frequency,
    nextRunDate: record.nextRunDate.toISOString(),
    endDate: record.endDate?.toISOString() ?? null,
    isActive: record.isActive,
  }
}

export function summarizeRule(rule: RuleRecord): RuleSummary {
  return { id: patternKey(rule.canonicalMerchant), merchant: rule.canonicalMerchant, category: rule.category.name }
}

/* ---------- Helpers ---------- */

/** The plain transaction fields a card can change; the category is resolved separately. */
function transactionFields(changes: DraftChanges | undefined): Partial<Omit<TransactionFields, "categoryId" | "category">> {
  if (!changes) return {}
  return {
    ...(changes.type !== undefined && { type: changes.type }),
    ...(changes.amount !== undefined && { amount: changes.amount }),
    ...(changes.merchant !== undefined && { merchant: changes.merchant }),
    ...(changes.date !== undefined && { date: changes.date }),
    ...(changes.note !== undefined && { note: changes.note }),
  }
}

function choose<T extends { id: string }>(candidates: T[], choiceId?: string): T {
  const chosen = choiceId
    ? candidates.find((candidate) => candidate.id === choiceId)
    : candidates.length === 1
      ? candidates[0]
      : undefined
  if (!chosen) throw new ChooseOneError()
  return chosen
}

function positiveAmount(value: string | null | undefined, missing: string): string {
  if (!value || !(Number(value) > 0)) throw new InvalidDraftError(missing)
  return value
}

async function categoryChange(deps: AssistantDeps, userId: string, changes: DraftChanges | undefined): Promise<Partial<TransactionFields>> {
  if (!changes || changes.categoryId === undefined) return {}
  const category: Category | null = changes.categoryId ? await deps.categories.byId(userId, changes.categoryId) : null
  return { categoryId: category?.id ?? null, category: category?.name ?? null }
}

/* ---------- Transactions ---------- */

const createTransaction: Handler<CreateTransactionPayload> = {
  async apply(deps, userId, payload, input) {
    const fieldChanges = transactionFields(input.changes)
    const fields: TransactionFields = {
      ...payload.transaction,
      ...fieldChanges,
      ...(await categoryChange(deps, userId, input.changes)),
    }
    // Milo picks the category again when the name or the type changed without one being
    // chosen, or when "Choose for me" was picked: income never keeps a spending category.
    const c = input.changes
    if (c && !c.categoryId && (c.categoryId === null || c.merchant !== undefined || c.type !== undefined)) {
      const { merchant, category } = await deps.categories.categorize(userId, fields.merchant, fields.type)
      if (c.merchant !== undefined) fields.merchant = merchant
      fields.categoryId = category?.id ?? null
      fields.category = category?.name ?? null
    }
    positiveAmount(fields.amount, "Add an amount before saving.")

    const created = await deps.transactions.create({
      userId,
      type: fields.type,
      amount: fields.amount,
      merchant: fields.merchant,
      categoryId: fields.categoryId,
      description: fields.note,
      transactionDate: new Date(fields.date),
      source: payload.source.channel,
      sourceMessageId: payload.source.messageId,
      rawInput: payload.source.rawInput,
    })
    return {
      transactionId: created.id,
      payload: {
        ...payload,
        transaction: {
          type: created.type,
          amount: created.amount.toString(),
          merchant: created.merchant,
          categoryId: created.category?.id ?? null,
          category: created.category?.name ?? null,
          date: created.transactionDate.toISOString(),
          note: fields.note,
        },
      },
    }
  },
  async undo(deps, userId, _payload, transactionId) {
    if (transactionId) await deps.transactions.delete(userId, transactionId)
  },
}

const updateTransaction: Handler<UpdateTransactionPayload> = {
  async apply(deps, userId, payload, input) {
    const target = choose(payload.candidates, input.choiceId)
    const fieldChanges = transactionFields(input.changes)
    const changes = { ...payload.changes, ...fieldChanges, ...(await categoryChange(deps, userId, input.changes)) }
    const updated = await deps.transactions.update(userId, target.id, {
      ...(changes.type && { type: changes.type }),
      ...(changes.amount && { amount: changes.amount }),
      ...(changes.merchant !== undefined && { merchant: changes.merchant }),
      ...(changes.categoryId !== undefined && { categoryId: changes.categoryId }),
      ...(changes.date && { transactionDate: new Date(changes.date) }),
      ...(changes.note !== undefined && { description: changes.note }),
    })
    if (!updated) throw new DraftConflictError("DISCARDED")
    return {
      transactionId: updated.id,
      payload: { ...payload, candidates: [summarizeTransaction(updated)], changes, before: target } as UpdateTransactionPayload,
    }
  },
}

const deleteTransaction: Handler<DeleteTransactionPayload> = {
  async apply(deps, userId, payload, input) {
    const target = choose(payload.candidates, input.choiceId)
    if (!(await deps.transactions.delete(userId, target.id))) throw new DraftConflictError("DISCARDED")
    return { transactionId: target.id, payload: { ...payload, candidates: [target] } }
  },
}

/* ---------- Budgets ---------- */

const setBudget: Handler<SetBudgetPayload> = {
  async apply(deps, userId, payload, input) {
    const amount = positiveAmount(input.changes?.amount ?? payload.budget.amount, "Add a monthly limit before saving.")
    // Look again at apply time: the budget may have been made since the message.
    const existing = (await deps.budgets.list(userId)).find((budget) => budget.category.id === payload.budget.categoryId)
    const saved = existing
      ? await deps.budgets.update(userId, existing.id, amount)
      : await deps.budgets.create({ userId, categoryId: payload.budget.categoryId, amount })
    if (!saved) throw new DraftConflictError("DISCARDED")
    return {
      payload: {
        ...payload,
        budget: { ...payload.budget, amount },
        previous: existing ? { budgetId: existing.id, amount: existing.amount } : null,
        result: summarizeBudget(saved),
      },
    }
  },
  async undo(deps, userId, payload) {
    if (payload.previous) {
      await deps.budgets.update(userId, payload.previous.budgetId, payload.previous.amount)
    } else if (payload.result) {
      await deps.budgets.delete(userId, payload.result.id)
    }
  },
}

const deleteBudget: Handler<DeleteBudgetPayload> = {
  async apply(deps, userId, payload, input) {
    const target = choose(payload.candidates, input.choiceId)
    if (!(await deps.budgets.delete(userId, target.id))) throw new DraftConflictError("DISCARDED")
    return { payload: { ...payload, candidates: [target] } }
  },
}

/* ---------- Goals ---------- */

async function freshGoal(deps: AssistantDeps, userId: string, id: string): Promise<GoalSummary | null> {
  const goal = await deps.goals.get(userId, id)
  return goal ? summarizeGoal(goal) : null
}

const createGoal: Handler<CreateGoalPayload> = {
  async apply(deps, userId, payload, input) {
    const name = (input.changes?.name ?? payload.goal.name)?.trim()
    if (!name) throw new InvalidDraftError("Name the goal before saving.")
    const targetAmount = positiveAmount(input.changes?.amount ?? payload.goal.targetAmount, "Add a target amount before saving.")
    const targetDate = input.changes?.targetDate !== undefined ? input.changes.targetDate : payload.goal.targetDate
    const created = await deps.goals.create({
      userId,
      name,
      targetAmount,
      targetDate: targetDate ? new Date(targetDate) : null,
    })
    return {
      payload: {
        ...payload,
        goal: { name, targetAmount, targetDate },
        result: (await freshGoal(deps, userId, created.id)) ?? undefined,
      },
    }
  },
  async undo(deps, userId, payload) {
    if (payload.result) await deps.goals.delete(userId, payload.result.id)
  },
}

const updateGoal: Handler<UpdateGoalPayload> = {
  async apply(deps, userId, payload, input) {
    const target = choose(payload.candidates, input.choiceId)
    const changes = {
      ...payload.changes,
      ...(input.changes?.name && { name: input.changes.name }),
      ...(input.changes?.amount && { targetAmount: input.changes.amount }),
      ...(input.changes?.targetDate !== undefined && { targetDate: input.changes.targetDate }),
    }
    const updated = await deps.goals.update(userId, target.id, {
      ...(changes.name && { name: changes.name }),
      ...(changes.targetAmount && { targetAmount: changes.targetAmount }),
      ...(changes.targetDate !== undefined && { targetDate: changes.targetDate ? new Date(changes.targetDate) : null }),
      ...(changes.status && { status: changes.status }),
    })
    if (!updated) throw new DraftConflictError("DISCARDED")
    const fresh = await freshGoal(deps, userId, target.id)
    return { payload: { ...payload, changes, candidates: [fresh ?? target], before: target } as UpdateGoalPayload }
  },
}

const deleteGoal: Handler<DeleteGoalPayload> = {
  async apply(deps, userId, payload, input) {
    const target = choose(payload.candidates, input.choiceId)
    if (!(await deps.goals.delete(userId, target.id))) throw new DraftConflictError("DISCARDED")
    return { payload: { ...payload, candidates: [target] } }
  },
}

const addSaving: Handler<AddSavingPayload> = {
  async apply(deps, userId, payload, input) {
    const goal = choose(payload.candidates, input.choiceId)
    const amount = positiveAmount(input.changes?.amount ?? payload.saving.amount, "Add how much you saved.")
    const note = input.changes?.note !== undefined ? input.changes.note : payload.saving.note
    const saving = await deps.goals.addSaving({ userId, goalId: goal.id, amount, note })
    if (!saving) throw new DraftConflictError("DISCARDED")
    const fresh = await freshGoal(deps, userId, goal.id)
    return {
      payload: {
        ...payload,
        candidates: [fresh ?? goal],
        saving: { amount, note },
        result: { goalId: goal.id, savingId: saving.id },
      },
    }
  },
  async undo(deps, userId, payload) {
    if (payload.result) await deps.goals.removeSaving(userId, payload.result.goalId, payload.result.savingId)
  },
}

/* ---------- Recurring payments ---------- */

const createRecurring: Handler<CreateRecurringPayload> = {
  async apply(deps, userId, payload, input) {
    const fields: RecurringFields = {
      ...payload.recurring,
      ...(input.changes?.amount && { amount: input.changes.amount }),
      ...(input.changes?.type && { type: input.changes.type }),
      ...(input.changes?.merchant !== undefined && { merchant: input.changes.merchant }),
      ...(input.changes?.date && { startDate: input.changes.date }),
      ...(input.changes?.frequency && { frequency: input.changes.frequency }),
      ...(input.changes?.endDate !== undefined && { endDate: input.changes.endDate || null }),
      ...(await categoryChange(deps, userId, input.changes)),
    }
    const amount = positiveAmount(fields.amount, "Add an amount before saving.")
    const start = new Date(fields.startDate)
    const end = fields.endDate ? new Date(fields.endDate) : null
    if (end && end.getTime() < start.getTime()) throw new InvalidDraftError("The last payment can't be before the first.")
    const created = await deps.recurring.create({
      userId,
      type: fields.type,
      amount,
      merchant: fields.merchant,
      categoryId: fields.categoryId,
      frequency: fields.frequency,
      startDate: start,
      nextRunDate: start,
      endDate: end,
    })
    return { payload: { ...payload, recurring: { ...fields, amount }, result: summarizeRecurring(created) } }
  },
  async undo(deps, userId, payload) {
    if (payload.result) await deps.recurring.delete(userId, payload.result.id)
  },
}

const updateRecurring: Handler<UpdateRecurringPayload> = {
  async apply(deps, userId, payload, input) {
    const target = choose(payload.candidates, input.choiceId)
    const changes = {
      ...payload.changes,
      ...(input.changes?.amount && { amount: input.changes.amount }),
      ...(input.changes?.date && { nextRunDate: input.changes.date }),
    }
    const next = changes.nextRunDate ? new Date(changes.nextRunDate) : new Date(target.nextRunDate)
    if (changes.endDate && new Date(changes.endDate).getTime() < next.getTime()) {
      throw new InvalidDraftError("The last payment can't be before the next one.")
    }
    const updated = await deps.recurring.update(userId, target.id, {
      ...(changes.amount && { amount: changes.amount }),
      ...(changes.isActive !== undefined && { isActive: changes.isActive }),
      ...(changes.nextRunDate && { nextRunDate: new Date(changes.nextRunDate) }),
      ...(changes.endDate !== undefined && { endDate: changes.endDate ? new Date(changes.endDate) : null }),
    })
    if (!updated) throw new DraftConflictError("DISCARDED")
    return {
      payload: {
        ...payload,
        changes,
        candidates: [summarizeRecurring(updated)],
        previous: { amount: target.amount, isActive: target.isActive, nextRunDate: target.nextRunDate, endDate: target.endDate ?? null },
      },
    }
  },
  async undo(deps, userId, payload) {
    const target = payload.candidates[0]
    if (!target || !payload.previous) return
    await deps.recurring.update(userId, target.id, {
      amount: payload.previous.amount,
      isActive: payload.previous.isActive,
      nextRunDate: new Date(payload.previous.nextRunDate),
      ...(payload.previous.endDate !== undefined && { endDate: payload.previous.endDate ? new Date(payload.previous.endDate) : null }),
    })
  },
}

const deleteRecurring: Handler<DeleteRecurringPayload> = {
  async apply(deps, userId, payload, input) {
    const target = choose(payload.candidates, input.choiceId)
    if (!(await deps.recurring.delete(userId, target.id))) throw new DraftConflictError("DISCARDED")
    return { payload: { ...payload, candidates: [target] } }
  },
}

/** After this one: the next date it's due. */
const nextAfter = (payload: RecurringDuePayload) => calculateNextRunDate(new Date(payload.due), payload.recurring.frequency)

/**
 * On to the next payment, or, after the last instalment (an EMI's final month),
 * finished: it stops, and no more "Did you pay it?" questions come.
 */
async function moveOn(deps: AssistantDeps, userId: string, payload: RecurringDuePayload) {
  const next = nextAfter(payload)
  const end = payload.recurring.endDate ? new Date(payload.recurring.endDate) : null
  if (end && next.getTime() > end.getTime()) await deps.recurring.update(userId, payload.recurring.id, { isActive: false })
  else await deps.recurring.update(userId, payload.recurring.id, { nextRunDate: next })
}

const recurringDue: Handler<RecurringDuePayload> = {
  async apply(deps, userId, payload, input) {
    const r = payload.recurring
    const amount = positiveAmount(input.changes?.amount ?? r.amount, "Add the amount you paid.")
    const date = input.changes?.date ?? payload.due
    const created = await deps.transactions.create({
      userId,
      type: r.type,
      amount,
      merchant: r.merchant,
      categoryId: r.categoryId,
      transactionDate: new Date(date),
      source: "WEB",
      recurringTransactionId: r.id,
      recurringOccurrenceDate: new Date(payload.due),
    })
    await moveOn(deps, userId, payload)
    return { transactionId: created.id, payload: { ...payload, paid: { amount, date: created.transactionDate.toISOString() } } }
  },
  async undo(deps, userId, payload, transactionId) {
    if (transactionId) await deps.transactions.delete(userId, transactionId)
    await deps.recurring.update(userId, payload.recurring.id, { nextRunDate: new Date(payload.due), isActive: true })
  },
  async discard(deps, userId, payload) {
    await moveOn(deps, userId, payload)
  },
}

/* ---------- Merchant rules ---------- */

const setRule: Handler<SetRulePayload> = {
  async apply(deps, userId, payload, input) {
    let rule = payload.rule
    if (input.changes?.categoryId) {
      const category = await deps.categories.byId(userId, input.changes.categoryId)
      if (!category) throw new InvalidDraftError("Choose a category.")
      rule = { ...rule, categoryId: category.id, category: category.name }
    }
    const key = patternKey(rule.merchant)
    const existing = (await deps.rules.list(userId)).find((r) => patternKey(r.canonicalMerchant) === key)
    const saved = await deps.rules.set({ userId, merchant: rule.merchant, categoryId: rule.categoryId })
    if (!saved) throw new InvalidDraftError("That merchant name can't be used for a rule.")
    return {
      payload: {
        ...payload,
        rule: { merchant: saved.canonicalMerchant, categoryId: saved.category.id, category: saved.category.name },
        previous: existing ? { categoryId: existing.category.id, category: existing.category.name } : null,
      },
    }
  },
  async undo(deps, userId, payload) {
    if (payload.previous) {
      await deps.rules.set({ userId, merchant: payload.rule.merchant, categoryId: payload.previous.categoryId })
    } else {
      await deps.rules.delete(userId, payload.rule.merchant)
    }
  },
}

const deleteRule: Handler<DeleteRulePayload> = {
  async apply(deps, userId, payload, input) {
    const target = choose(payload.candidates, input.choiceId)
    if (!(await deps.rules.delete(userId, target.merchant))) throw new DraftConflictError("DISCARDED")
    return { payload: { ...payload, candidates: [target] } }
  },
}

/* ---------- Categories ---------- */

const createCategory: Handler<CreateCategoryPayload> = {
  async apply(deps, userId, payload) {
    const made = await deps.categories.create(userId, payload.category.name)
    return { payload: { ...payload, category: { id: made.id, name: made.name, glyph: made.glyph ?? null, tone: made.tone ?? null } } }
  },
  // Taking it back deletes it; anything put in it since moves to Other.
  async undo(deps, userId, payload) {
    if (payload.category.id) await deps.categories.remove(userId, payload.category.id)
  },
}

export const HANDLERS: { [K in DraftKind]: Handler<PayloadByKind[K]> } = {
  CREATE_TRANSACTION: createTransaction,
  UPDATE_TRANSACTION: updateTransaction,
  DELETE_TRANSACTION: deleteTransaction,
  SET_BUDGET: setBudget,
  DELETE_BUDGET: deleteBudget,
  CREATE_GOAL: createGoal,
  UPDATE_GOAL: updateGoal,
  DELETE_GOAL: deleteGoal,
  ADD_SAVING: addSaving,
  CREATE_RECURRING: createRecurring,
  UPDATE_RECURRING: updateRecurring,
  DELETE_RECURRING: deleteRecurring,
  RECURRING_DUE: recurringDue,
  SET_RULE: setRule,
  DELETE_RULE: deleteRule,
  CREATE_CATEGORY: createCategory,
}

/** One handler, typed loosely: the payload stored with a draft always matches its kind. */
export function handlerFor(kind: DraftKind): Handler<DraftPayload> {
  return HANDLERS[kind] as unknown as Handler<DraftPayload>
}
