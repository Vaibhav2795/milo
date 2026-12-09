import type { AssistantDeps, TransactionRecord } from "./deps.js"
import { handlerFor, type CreateTransactionPayload, type DraftKind, type DraftPayload, type TransactionFields } from "./draft-kinds.js"

import { DraftConflictError, DraftNotFoundError, InvalidDraftError, type DraftStatus as Status } from "./draft-errors.js"

export type { DraftKind } from "./draft-kinds.js"
export * from "./draft-errors.js"

/** What a card shows: the payload's fields, minus where the message came from. */
export type DraftView = {
  id: string
  kind: DraftKind
  status: Status
  transactionId: string | null
  english: string | null
  /** True when this saved change can be taken back. */
  undoable: boolean
} & Record<string, unknown>

/** The user's edits on a card. Each kind reads the fields it understands. */
export type DraftChanges = {
  type?: "EXPENSE" | "INCOME" | "TRANSFER"
  amount?: string
  merchant?: string | null
  categoryId?: string | null
  date?: string
  note?: string | null
  name?: string
  targetDate?: string | null
  /** How often a repeating payment runs. */
  frequency?: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"
  /** A repeating payment's last date; empty or null clears it. */
  endDate?: string | null
}

export type ConfirmInput = {
  changes?: DraftChanges
  /** Which candidate an edit or delete applies to, when there was more than one. */
  choiceId?: string
  /** Older name for choiceId, from transaction cards. */
  transactionId?: string
}

type Row = {
  id: string
  kind: DraftKind
  status: Status
  payload: unknown
  transactionId: string | null
}

/**
 * Changes Milo understood, saved straight away or waiting for the user.
 * Every move between states happens once, however often a button is tapped.
 */
export class ChatDrafts {
  constructor(private readonly deps: AssistantDeps) {}

  /** Applies a clear change now; the card offers Undo where the kind allows it. */
  async saveNow(userId: string, kind: DraftKind, payload: DraftPayload): Promise<DraftView> {
    const result = await handlerFor(kind).apply(this.deps, userId, payload, {})
    const row = await this.deps.prisma.chatDraft.create({
      data: {
        userId,
        kind,
        status: "CONFIRMED",
        payload: result.payload,
        transactionId: result.transactionId ?? null,
        resolvedAt: new Date(),
      },
    })
    return toView(row as Row)
  }

  async propose(userId: string, kind: DraftKind, payload: DraftPayload): Promise<DraftView> {
    const row = await this.deps.prisma.chatDraft.create({
      data: { userId, kind, status: "PROPOSED", payload },
    })
    return toView(row as Row)
  }

  /**
   * Cards as they are now. A saved transaction shows its current fields, so a
   * change made later (its category, from the details sheet) shows in the chat too.
   */
  async views(userId: string, ids: string[]): Promise<Map<string, DraftView>> {
    if (ids.length === 0) return new Map()
    const rows = (await this.deps.prisma.chatDraft.findMany({ where: { userId, id: { in: ids } } })) as Row[]
    const saved = rows.filter(isSavedTransaction).map((row) => row.transactionId!)
    const live = new Map((await this.liveTransactions(userId, saved)).map((record) => [record.id, record]))
    return new Map(rows.map((row) => [row.id, withLive(toView(row), live.get(row.transactionId ?? ""))]))
  }

  async view(userId: string, id: string): Promise<DraftView> {
    const view = (await this.views(userId, [id])).get(id)
    if (!view) throw new DraftNotFoundError()
    return view
  }

  /** Moves a saved transaction to another category, from its card. Undo is the same call with the old one. */
  async changeCategory(userId: string, id: string, categoryId: string): Promise<DraftView> {
    const row = await this.savedTransaction(userId, id)
    const category = await this.deps.categories.byId(userId, categoryId)
    if (!category) throw new InvalidDraftError("Choose a category.")
    const updated = await this.deps.transactions.update(userId, row.transactionId!, { categoryId: category.id })
    if (!updated) throw new InvalidDraftError("This transaction was deleted.")

    // The card's own copy follows too, for anything that reads it without the live overlay.
    const payload = row.payload as CreateTransactionPayload
    await this.deps.prisma.chatDraft.update({
      where: { id },
      data: { payload: { ...payload, transaction: { ...payload.transaction, categoryId: category.id, category: category.name } } },
    })
    return (await this.views(userId, [id])).get(id)!
  }

  /**
   * "Always put Only Whats Needed in Shopping": a merchant rule from a saved
   * transaction's current category. Saved as its own change, so it has Undo.
   */
  async rememberCategory(userId: string, id: string): Promise<DraftView> {
    const row = await this.savedTransaction(userId, id)
    const [record] = await this.liveTransactions(userId, [row.transactionId!])
    if (!record) throw new InvalidDraftError("This transaction was deleted.")
    if (!record.merchant || !record.category) throw new InvalidDraftError("This one needs a name and a category first.")
    return this.saveNow(userId, "SET_RULE", {
      english: null,
      rule: { merchant: record.merchant, categoryId: record.category.id, category: record.category.name },
    })
  }

  private async savedTransaction(userId: string, id: string): Promise<Row> {
    const row = await this.find(userId, id)
    if (row.kind !== "CREATE_TRANSACTION" || !row.transactionId) throw new InvalidDraftError("Only a saved transaction can change category.")
    if (row.status !== "CONFIRMED") throw new DraftConflictError(row.status)
    return row
  }

  private async liveTransactions(userId: string, ids: string[]): Promise<TransactionRecord[]> {
    if (ids.length === 0) return []
    return this.deps.transactions.byIds(userId, ids)
  }

  async confirm(userId: string, id: string, input: ConfirmInput = {}): Promise<DraftView> {
    const { row, moved } = await this.claim(userId, id, "PROPOSED", "CONFIRMED")
    if (!moved) return toView(row)

    try {
      const choice = { ...input, choiceId: input.choiceId ?? input.transactionId }
      const result = await handlerFor(row.kind).apply(this.deps, userId, row.payload as DraftPayload, choice)
      const updated = await this.deps.prisma.chatDraft.update({
        where: { id },
        data: { payload: result.payload, transactionId: result.transactionId ?? null },
      })
      return toView(updated as Row)
    } catch (error) {
      await this.deps.prisma.chatDraft.update({ where: { id }, data: { status: "PROPOSED", resolvedAt: null } })
      throw error
    }
  }

  async discard(userId: string, id: string): Promise<DraftView> {
    const { row, moved } = await this.claim(userId, id, "PROPOSED", "DISCARDED")
    const handler = handlerFor(row.kind)
    if (moved && handler.discard) {
      try {
        await handler.discard(this.deps, userId, row.payload as DraftPayload)
      } catch (error) {
        await this.deps.prisma.chatDraft.update({ where: { id }, data: { status: "PROPOSED", resolvedAt: null } })
        throw error
      }
    }
    return toView({ ...row, status: "DISCARDED" })
  }

  /** Puts things back as they were before a saved change. */
  async undo(userId: string, id: string): Promise<DraftView> {
    const handler = handlerFor((await this.find(userId, id)).kind)
    if (!handler.undo) throw new DraftConflictError("CONFIRMED")

    const { row, moved } = await this.claim(userId, id, "CONFIRMED", "UNDONE")
    if (moved) {
      try {
        await handler.undo(this.deps, userId, row.payload as DraftPayload, row.transactionId)
      } catch (error) {
        await this.deps.prisma.chatDraft.update({ where: { id }, data: { status: "CONFIRMED" } })
        throw error
      }
    }
    return toView({ ...row, status: "UNDONE" })
  }

  private async find(userId: string, id: string): Promise<Row> {
    const row = await this.deps.prisma.chatDraft.findFirst({ where: { id, userId } })
    if (!row) throw new DraftNotFoundError()
    return row as Row
  }

  /**
   * Moves a draft from one status to the next exactly once. `moved` is false
   * when an earlier call already moved it there; any other status conflicts.
   */
  private async claim(userId: string, id: string, from: Status, to: Status): Promise<{ row: Row; moved: boolean }> {
    const before = await this.find(userId, id)
    const { count } = await this.deps.prisma.chatDraft.updateMany({
      where: { id, userId, status: from },
      data: { status: to, resolvedAt: new Date() },
    })

    if (count === 1) return { row: before, moved: true }

    const now = await this.find(userId, id)
    if (now.status === to) return { row: now, moved: false }
    throw new DraftConflictError(now.status)
  }
}

export function toView(row: Row): DraftView {
  const { english, ...fields } = (row.payload ?? {}) as Record<string, unknown>
  delete fields.source
  return {
    ...fields,
    id: row.id,
    kind: row.kind,
    status: row.status,
    transactionId: row.transactionId,
    english: typeof english === "string" ? english : null,
    undoable: row.status === "CONFIRMED" && handlerFor(row.kind)?.undo !== undefined,
  }
}

function isSavedTransaction(row: Row): boolean {
  return row.kind === "CREATE_TRANSACTION" && row.status === "CONFIRMED" && row.transactionId !== null
}

/** A saved transaction card with the transaction's fields as they are now. */
function withLive(view: DraftView, record: TransactionRecord | undefined): DraftView {
  if (!record) return view
  const stored = view.transaction as TransactionFields | undefined
  const transaction: TransactionFields = {
    type: record.type,
    amount: record.amount.toString(),
    merchant: record.merchant,
    categoryId: record.category?.id ?? null,
    category: record.category?.name ?? null,
    date: record.transactionDate.toISOString(),
    note: record.description !== undefined ? record.description : (stored?.note ?? null),
  }
  return { ...view, transaction }
}
