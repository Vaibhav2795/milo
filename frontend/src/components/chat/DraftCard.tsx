import { useEffect, useId, useRef, useState, type FC, type FormEvent, type KeyboardEvent, type ReactNode } from "react"
import { changeDraftCategory, confirmDraft, discardDraft, rememberDraftCategory, undoDraft } from "../../api/chat"
import { ApiError } from "../../lib/apiClient"
import { formatInr, formatSignedAmount, formatTransactionDate } from "../../lib/formatInr"
import { categoryGlyph, categoryTone, transactionGlyph, transactionTone } from "../../lib/transactionDisplay"
import { loadCategories } from "../../hooks/useCategories"
import { useWords, wordsFor, type CardWords } from "../../lib/cardWords"
import { haptic, noteSave } from "../../lib/feedback"
import { announce, spokenDraft } from "../../lib/announce"
import { refreshFinancialData } from "../../lib/refreshData"
import type { Category } from "../../types/category"
import type {
  BudgetSummary,
  Candidate,
  ConfirmInput,
  Draft,
  DraftChanges,
  DraftFields,
  DraftKind,
  Frequency,
  GoalSummary,
  RecurringSummary,
  RuleSummary,
  TransactionKind,
  TransactionSummary,
} from "../../types/chat"
import { budgetLine, formatMonthYear, FREQUENCY, goalLine, ItemLine, recurringLine, ruleLine } from "./ItemLine"
import { Glyph, isGlyphName, isTone } from "../Glyph"
import Modal from "../Modal"
import { isCompactViewport, motionAllowed } from "../../lib/spring"
import { useToast } from "../Toast"
import { CategoryPicker, needsCategory } from "./CategoryPicker"
import { NewCategory } from "./NewCategory"
import { RecurringSheet } from "./RecurringSheet"
import { TransactionLine } from "./TransactionLine"
import { SwipeRow, type SwipeAction } from "./SwipeRow"

type Props = {
  draft: Draft
  categories: Category[]
  onChange: (draft: Draft) => void
  /** Opens a saved transaction's details sheet. */
  onOpen?: (draft: Draft) => void
  /** Its transaction was deleted since (from the details sheet). */
  removed?: boolean
  /** Deletes a saved transaction (offered when swiping a row that can no longer be undone). */
  onDelete?: (draft: Draft) => void
  /** Arrived just now (not from history): a card missing details may open its form by itself. */
  fresh?: boolean
}

/**
 * Whether a card missing details opens its form straight away. Inline (wide
 * screens) that's always fine; on a phone the form is a sheet over the chat, so
 * only for a reply that just arrived, never for an old card on reload.
 */
function opensByItself(fresh: boolean): boolean {
  return fresh || !isCompactViewport()
}

type Busy = null | "confirm" | "discard" | "undo"

/**
 * A change Milo understood. Clear ones arrive saved, with Undo. Unclear ones,
 * edits and deletes wait here until the user confirms.
 */
export const DraftCard: FC<Props> = ({ draft, categories, onChange, onOpen, removed = false, onDelete, fresh = false }) => {
  const w = useWords()
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState<string | null>(null)
  useCategoryRefresh(draft, fresh)

  async function run(kind: Exclude<Busy, null>, action: () => Promise<Draft>) {
    if (busy) return
    setBusy(kind)
    setError(null)
    try {
      const next = await action()
      onChange(next)
      refreshFinancialData()
      const spoken = spokenDraft(next)
      if (spoken) announce(spoken)
      if (kind === "undo") haptic("undo")
      else if (next.status === "CONFIRMED") {
        haptic("save")
        noteSave()
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "That didn't go through. Try again.")
    } finally {
      setBusy(null)
    }
  }

  const actions = {
    busy,
    confirm: (input?: ConfirmInput) => run("confirm", () => confirmDraft(draft.id, input)),
    discard: () => run("discard", () => discardDraft(draft.id)),
    undo: () => run("undo", () => undoDraft(draft.id)),
  }

  // A saved transaction's row swipes left for what the card doesn't already show as a
  // button: Edit (its details sheet) and Delete. Undo stays on the card, not repeated here.
  // While Undo is still offered, Delete goes through it, so the card shows "Undone".
  const swipe: SwipeAction[] = []
  if (draft.kind === "CREATE_TRANSACTION" && draft.status === "CONFIRMED" && draft.transactionId && !removed && busy === null) {
    if (onOpen) swipe.push({ label: w.edit, tone: "neutral", onAction: () => onOpen(draft) })
    if (draft.undoable) swipe.push({ label: w.delete, tone: "danger", onAction: actions.undo })
    else if (onDelete) swipe.push({ label: w.delete, tone: "danger", onAction: () => onDelete(draft) })
  }

  const card = (
    <article
      className={`chat-card rounded-2xl flex flex-col gap-3 ${draft.status === "PROPOSED" ? "p-4" : "settled px-4 py-3"}`}
      aria-label={cardLabel(draft)}
      aria-busy={busy !== null}
    >
      {draft.status === "PROPOSED" && draft.english && (
        <p className="understood flex items-start gap-1.5" style={{ fontSize: "var(--text-ui)" }}>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0 mt-[2px]">
            <path d="M8 1.5l1.6 4.1 4.1 1.6-4.1 1.6L8 13l-1.6-4.2L2.3 7.2l4.1-1.6z" fill="currentColor" />
          </svg>
          <span>
            <span className="font-semibold">{w.understood}</span>{" "}
            <span className="text-foreground">“{draft.english}”</span>
          </span>
        </p>
      )}
      {draft.kind === "CREATE_TRANSACTION" && draft.transaction ? (
        <CreateBody
          draft={draft}
          fields={draft.transaction}
          categories={categories}
          onChange={onChange}
          onOpen={onOpen}
          removed={removed}
          fresh={fresh}
          {...actions}
        />
      ) : CREATES.has(draft.kind) ? (
        <SetBody draft={draft} categories={categories} fresh={fresh} {...actions} />
      ) : (
        <ChangeBody draft={draft} mode={modeOf(draft.kind)} {...actions} />
      )}
      {error && (
        <p role="alert" className="text-danger" style={{ fontSize: "var(--text-ui)" }}>
          {error}
        </p>
      )}
    </article>
  )
  return swipe.length > 0 ? <SwipeRow actions={swipe}>{card}</SwipeRow> : card
}

/**
 * A category made (or taken back) in chat: fetch the list again so pickers
 * offer it, with its icon. Old cards from history don't trigger it.
 */
function useCategoryRefresh(draft: Draft, fresh: boolean) {
  const seen = useRef<string | null>(null)
  useEffect(() => {
    if (draft.kind !== "CREATE_CATEGORY") return
    const before = seen.current
    seen.current = draft.status
    if (before === null ? fresh : before !== draft.status) void loadCategories(true)
  }, [draft.kind, draft.status, fresh])
}

/** Kinds that make or set one thing, shown as that thing with Save. */
const CREATES = new Set<DraftKind>(["SET_BUDGET", "CREATE_GOAL", "CREATE_RECURRING", "SET_RULE", "CREATE_CATEGORY", "RECURRING_DUE"])

type Mode = "update" | "delete" | "add"

function modeOf(kind: DraftKind): Mode {
  if (kind.startsWith("DELETE_")) return "delete"
  if (kind === "ADD_SAVING") return "add"
  return "update"
}

const WHAT: Record<DraftKind, string> = {
  CREATE_TRANSACTION: "New transaction",
  UPDATE_TRANSACTION: "Change",
  DELETE_TRANSACTION: "Delete",
  SET_BUDGET: "Budget",
  DELETE_BUDGET: "Delete budget",
  CREATE_GOAL: "New goal",
  UPDATE_GOAL: "Goal change",
  DELETE_GOAL: "Delete goal",
  ADD_SAVING: "Saving",
  CREATE_RECURRING: "New repeating payment",
  UPDATE_RECURRING: "Repeating payment change",
  DELETE_RECURRING: "Delete repeating payment",
  SET_RULE: "Merchant rule",
  DELETE_RULE: "Delete rule",
  CREATE_CATEGORY: "New category",
  RECURRING_DUE: "Payment due",
}

function cardLabel(draft: Draft): string {
  return `${WHAT[draft.kind]}, ${statusWord(draft).toLowerCase()}`
}

/** What happened, in the card's own words: "Saved", "Paused", "Kept"… */
function statusWord(draft: Draft, w: CardWords = wordsFor("ENGLISH")): string {
  switch (draft.status) {
    case "PROPOSED":
      return w.waiting
    case "UNDONE":
      return w.undone
    case "DISCARDED":
      if (draft.kind === "RECURRING_DUE") return w.notPaid
      return modeOf(draft.kind) === "delete" ? w.kept : draft.kind.startsWith("UPDATE_") ? w.cancelled : w.discarded
  }
  switch (draft.kind) {
    case "CREATE_TRANSACTION":
    case "SET_RULE":
      return w.saved
    case "SET_BUDGET":
      return draft.previous ? w.updated : w.set
    case "CREATE_GOAL":
    case "CREATE_CATEGORY":
      return w.created
    case "ADD_SAVING":
      return w.added(draft.saving?.amount ? formatInr(draft.saving.amount) : undefined)
    case "CREATE_RECURRING":
      return w.scheduled
    case "RECURRING_DUE":
      return w.paid
    case "UPDATE_RECURRING": {
      const keys = Object.keys(draft.changes ?? {})
      if (keys.length === 1 && draft.changes?.isActive !== undefined) return draft.changes.isActive ? w.resumed : w.paused
      return w.updated
    }
    case "DELETE_RULE":
      return w.removed
    default:
      return modeOf(draft.kind) === "delete" ? w.deleted : w.updated
  }
}

type ActionProps = {
  busy: Busy
  confirm: (input?: ConfirmInput) => void
  discard: () => void
  undo: () => void
}

/* ---------- New transaction ---------- */

type SavedProps = { onChange: (draft: Draft) => void; onOpen?: (draft: Draft) => void; removed: boolean }

const CreateBody: FC<{ draft: Draft; fields: DraftFields; categories: Category[]; fresh: boolean } & ActionProps & SavedProps> = ({
  draft,
  fresh,
  fields,
  categories,
  busy,
  confirm,
  discard,
  undo,
  onChange,
  onOpen,
  removed,
}) => {
  const w = useWords()
  const missingAmount = !(Number(fields.amount) > 0)
  const [editing, setEditing] = useState(() => draft.status === "PROPOSED" && (missingAmount || !fields.merchant) && opensByItself(fresh))

  if (draft.status === "PROPOSED" && editing) {
    const cancel = missingAmount ? discard : () => setEditing(false)
    return (
      <EditSurface title={fields.merchant || NEW_TITLE[fields.type]} onClose={cancel} busy={busy} behind={<TransactionLine {...fields} />}>
        <DraftEditor
          fields={fields}
          categories={categories}
          busy={busy}
          onSave={(changes) => confirm({ changes })}
          onCancel={cancel}
          cancelLabel={missingAmount ? w.discard : w.back}
        />
      </EditSurface>
    )
  }

  const struck = draft.status === "UNDONE" || draft.status === "DISCARDED"

  if (draft.status !== "PROPOSED") {
    return (
      <SavedTransaction
        draft={draft}
        fields={fields}
        categories={categories}
        struck={struck || removed}
        busy={busy}
        undo={undo}
        onChange={onChange}
        onOpen={onOpen}
        removed={removed}
      />
    )
  }

  return (
    <>
      <TransactionLine {...fields} />
      <Buttons>
        <GhostButton onClick={discard} disabled={busy !== null}>
          {w.discard}
        </GhostButton>
        <GhostButton onClick={() => setEditing(true)} disabled={busy !== null}>
          {w.edit}
        </GhostButton>
        <PrimaryButton onClick={() => confirm()} disabled={busy !== null} busy={busy === "confirm"}>
          {w.save}
        </PrimaryButton>
      </Buttons>
    </>
  )
}

/**
 * Where a card's edit form shows: inside the card on wide screens; on a phone,
 * in a bottom sheet (drag down to close) while the card keeps its line, so the
 * form isn't squeezed between the chat and the keyboard.
 */
const EditSurface: FC<{ title: string; onClose: () => void; busy: Busy; behind: ReactNode; children: ReactNode }> = ({
  title,
  onClose,
  busy,
  behind,
  children,
}) => {
  const [compact] = useState(isCompactViewport)
  const titleId = useId()
  if (!compact) return <>{children}</>
  return (
    <>
      {behind}
      <Modal onClose={onClose} labelledBy={titleId} dismissible={busy === null}>
        <h2 id={titleId} className="font-semibold pb-3 truncate" style={{ fontSize: "var(--text-title, 1.0625rem)" }}>
          {title}
        </h2>
        {children}
      </Modal>
    </>
  )
}

/** The sheet's title while the entry has no name yet. */
const NEW_TITLE: Record<TransactionKind, string> = { EXPENSE: "New expense", INCOME: "New income", TRANSFER: "New transfer" }

const TYPES: { value: TransactionKind; label: string }[] = [
  { value: "EXPENSE", label: "Spent" },
  { value: "INCOME", label: "Received" },
  { value: "TRANSFER", label: "Sent" },
]

function toDateInput(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Inline edit form. Only fields the user changed are sent. */
const DraftEditor: FC<{
  fields: DraftFields
  categories: Category[]
  busy: Busy
  onSave: (changes: DraftChanges) => void
  onCancel: () => void
  cancelLabel: string
}> = ({ fields, categories, busy, onSave, onCancel, cancelLabel }) => {
  const w = useWords()
  const id = useId()
  const [type, setType] = useState(fields.type)
  const [amount, setAmount] = useState(Number(fields.amount) > 0 ? fields.amount : "")
  const [merchant, setMerchant] = useState(fields.merchant ?? "")
  const [categoryId, setCategoryId] = useState(() =>
    fitsType(fields.type, fields.categoryId ?? "", categories) ? (fields.categoryId ?? "") : "",
  )
  const [date, setDate] = useState(toDateInput(fields.date))
  const form = useRef<HTMLFormElement>(null)

  // The form is taller than the card it replaces: keep its buttons above the composer.
  useEffect(() => {
    form.current?.scrollIntoView?.({ block: "nearest", behavior: motionAllowed() ? "smooth" : "auto" })
  }, [])

  const cleanAmount = amount.replace(/[,\s₹]/g, "")
  const amountValid = /^\d{1,12}(?:\.\d{1,2})?$/.test(cleanAmount) && Number(cleanAmount) > 0

  function submit(event?: FormEvent) {
    event?.preventDefault()
    if (!amountValid || busy) return
    const changes: DraftChanges = {}
    if (type !== fields.type) changes.type = type
    if (cleanAmount !== fields.amount) changes.amount = cleanAmount
    if (merchant.trim() !== (fields.merchant ?? "")) changes.merchant = merchant.trim() || null
    if (categoryId !== (fields.categoryId ?? "")) changes.categoryId = categoryId || null
    if (date && date !== toDateInput(fields.date)) changes.date = new Date(`${date}T12:00:00`).toISOString()
    onSave(changes)
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) submit()
  }

  return (
    <form ref={form} onSubmit={submit} onKeyDown={onKeyDown} className="flex flex-col gap-3 scroll-mb-28">
      <div role="radiogroup" aria-label="Type" className="segmented flex rounded-xl p-1 gap-1">
        {TYPES.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={type === option.value}
            onClick={() => {
              setType(option.value)
              // Income can't stay in a spending category (EMI, Food…): let Milo choose again.
              if (!fitsType(option.value, categoryId, categories)) setCategoryId("")
            }}
            className="flex-1 rounded-lg py-1.5 font-semibold"
            style={{ fontSize: "var(--text-ui)" }}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="edit-fields grid grid-cols-2 gap-3">
        <div className="edit-field">
          <label htmlFor={`${id}-amount`} className={labelClass} style={labelStyle}>
            Amount
          </label>
          <input
            id={`${id}-amount`}
            inputMode="decimal"
            autoComplete="off"
            autoFocus={!amountValid}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="₹0"
            aria-invalid={amount !== "" && !amountValid}
            className="field w-full rounded-xl px-3 py-2 tabular-nums"
          />
        </div>
        <div className="edit-field">
          <label htmlFor={`${id}-date`} className={labelClass} style={labelStyle}>
            Date
          </label>
          <input
            id={`${id}-date`}
            type="date"
            value={date}
            max={toDateInput(new Date().toISOString())}
            onChange={(event) => setDate(event.target.value)}
            className="field w-full rounded-xl px-3 py-2"
          />
        </div>
        <div className="edit-field">
          <label htmlFor={`${id}-merchant`} className={labelClass} style={labelStyle}>
            {type === "INCOME" ? "From" : type === "TRANSFER" ? "To" : "Where"}
          </label>
          <input
            id={`${id}-merchant`}
            autoComplete="off"
            value={merchant}
            onChange={(event) => setMerchant(event.target.value)}
            placeholder={type === "INCOME" ? "e.g. Salary" : type === "TRANSFER" ? "e.g. Mom" : "e.g. Swiggy"}
            className="field w-full rounded-xl px-3 py-2"
          />
        </div>
        <div className="edit-field">
          <label htmlFor={`${id}-category`} className={labelClass} style={labelStyle}>
            Category
          </label>
          <CategorySelect id={`${id}-category`} value={categoryId} categories={categories} onChange={setCategoryId} automatic moneyIn={type === "INCOME"} />
        </div>
      </div>
      <Buttons>
        <GhostButton onClick={onCancel} disabled={busy !== null}>
          {cancelLabel}
        </GhostButton>
        <PrimaryButton type="submit" disabled={!amountValid || busy !== null} busy={busy === "confirm"}>
          {w.save}
        </PrimaryButton>
      </Buttons>
    </form>
  )
}

/* ---------- Set up a budget, goal, repeating payment or rule ---------- */

type FieldSpec = {
  key: "amount" | "name" | "merchant" | "targetDate" | "categoryId" | "frequency" | "date" | "endDate"
  label: string
  input: "amount" | "text" | "date" | "category" | "frequency"
  initial: string
  required?: boolean
  placeholder?: string
  /** A date in the past is fine (a payment already made). */
  anyDate?: boolean
}

/** The subject line and the fields an unclear card asks for, by kind. */
function setup(draft: Draft): { line: Parameters<typeof ItemLine>[0]; fields: FieldSpec[] } | null {
  const amountOrEmpty = (value: string | null | undefined) => (value && Number(value) > 0 ? value : "")
  switch (draft.kind) {
    case "SET_BUDGET": {
      const budget = draft.budget
      if (!budget) return null
      const amount = amountOrEmpty(budget.amount)
      return {
        line: {
          icon: categoryGlyph(budget.category),
          tone: categoryTone(budget.category),
          title: `${budget.category} budget`,
          subtitle: draft.previous?.amount ? `Was ${formatInr(draft.previous.amount)} a month` : "Every month",
          value: amount ? formatInr(amount) : "₹ —",
          valueColor: amount ? undefined : "var(--color-subtle)",
        },
        fields: [{ key: "amount", label: "Monthly limit", input: "amount", initial: amount, required: true }],
      }
    }
    case "CREATE_GOAL": {
      const goal = draft.goal
      if (!goal) return null
      const amount = amountOrEmpty(goal.targetAmount)
      return {
        line: {
          icon: "target",
          tone: "green",
          title: goal.name ?? "Name your goal",
          subtitle: goal.targetDate ? `By ${formatMonthYear(goal.targetDate)}` : "No date set",
          value: amount ? formatInr(amount) : "₹ —",
          valueColor: amount ? undefined : "var(--color-subtle)",
        },
        fields: [
          { key: "name", label: "Goal", input: "text", initial: goal.name ?? "", required: true, placeholder: "e.g. New bike" },
          { key: "amount", label: "Target", input: "amount", initial: amount, required: true },
          { key: "targetDate", label: "By (optional)", input: "date", initial: goal.targetDate?.slice(0, 10) ?? "" },
        ],
      }
    }
    case "CREATE_RECURRING": {
      const r = draft.recurring
      if (!r) return null
      const amount = amountOrEmpty(r.amount)
      return {
        line: {
          icon: transactionGlyph(r.type, r.category),
          tone: transactionTone(r.type, r.category),
          title: r.merchant ?? "Name it",
          subtitle: `${FREQUENCY[r.frequency]} · from ${formatTransactionDate(r.startDate)}${r.endDate ? ` · ends ${formatMonthYear(r.endDate)}` : ""}${r.category ? ` · ${r.category}` : ""}`,
          value: amount ? formatInr(amount) : "₹ —",
          valueColor: amount ? undefined : "var(--color-subtle)",
        },
        fields: [
          { key: "merchant", label: "Name", input: "text", initial: r.merchant ?? "", required: true, placeholder: "e.g. Netflix" },
          { key: "amount", label: "Amount", input: "amount", initial: amount, required: true },
          { key: "categoryId", label: "Category", input: "category", initial: r.categoryId ?? "" },
          { key: "frequency", label: "How often", input: "frequency", initial: r.frequency, required: true },
          { key: "date", label: "Next payment", input: "date", initial: toDateInput(r.startDate), required: true },
          { key: "endDate", label: "Last payment (optional)", input: "date", initial: r.endDate ? toDateInput(r.endDate) : "" },
        ],
      }
    }
    case "RECURRING_DUE": {
      const r = draft.recurring as unknown as RecurringSummary | undefined
      if (!r || !draft.due) return null
      const paid = draft.paid
      return {
        line: {
          icon: transactionGlyph(r.type, r.category),
          tone: transactionTone(r.type, r.category),
          title: r.merchant ?? "Repeating payment",
          subtitle: paid
            ? `${formatTransactionDate(paid.date)}${r.category ? ` · ${r.category}` : ""}`
            : `Due ${formatTransactionDate(draft.due)}${r.category ? ` · ${r.category}` : ""}`,
          // Recorded, it's money out like any other; until then it's just the amount.
          value: paid ? formatSignedAmount(r.type, paid.amount) : formatInr(r.amount),
        },
        fields: [
          { key: "amount", label: "Amount paid", input: "amount", initial: amountOrEmpty(r.amount), required: true },
          { key: "date", label: "Paid on", input: "date", initial: toDateInput(draft.due), required: true, anyDate: true },
        ],
      }
    }
    case "SET_RULE": {
      const rule = draft.rule
      if (!rule) return null
      return {
        line: {
          icon: categoryGlyph(rule.category),
          tone: categoryTone(rule.category),
          title: rule.merchant,
          subtitle: draft.previous?.category ? `Always ${rule.category} (was ${draft.previous.category})` : `Always ${rule.category}`,
        },
        fields: [{ key: "categoryId", label: "Category", input: "category", initial: rule.categoryId, required: true }],
      }
    }
    case "CREATE_CATEGORY": {
      const category = draft.category
      if (!category) return null
      return {
        line: {
          icon: category.glyph && isGlyphName(category.glyph) ? category.glyph : categoryGlyph(category.name),
          tone: category.tone && isTone(category.tone) ? category.tone : categoryTone(category.name),
          title: category.name,
          subtitle: "Your own category",
        },
        fields: [],
      }
    }
    default:
      return null
  }
}

const SetBody: FC<{ draft: Draft; categories: Category[]; fresh: boolean } & ActionProps> = ({
  draft,
  fresh,
  categories,
  busy,
  confirm,
  discard,
  undo,
}) => {
  const w = useWords()
  const spec = setup(draft)
  const incomplete = spec?.fields.some((field) => field.required && !field.initial) ?? false
  const [editing, setEditing] = useState(() => draft.status === "PROPOSED" && incomplete && opensByItself(fresh))
  // A saved repeating payment opens to edit, like one in a list. Undefined until
  // edited here; null once deleted from the sheet.
  const savedRecurring =
    draft.kind === "CREATE_RECURRING" && draft.status === "CONFIRMED" ? (draft.result as RecurringSummary | undefined) : undefined
  const [recurringNow, setRecurringNow] = useState<RecurringSummary | null | undefined>(undefined)
  const [sheetOpen, setSheetOpen] = useState(false)
  if (!spec) return null
  // A due payment is a question: did you pay it?
  const due = draft.kind === "RECURRING_DUE"
  const noLabel = due ? w.notPaid : w.discard
  const yesLabel = due ? w.paid : w.save

  if (draft.status === "PROPOSED" && editing) {
    const cancel = incomplete ? discard : () => setEditing(false)
    return (
      <EditSurface title={spec.line.title || w.edit} onClose={cancel} busy={busy} behind={<ItemLine {...spec.line} />}>
        <FieldsEditor
          fields={spec.fields}
          categories={categories}
          busy={busy}
          onSave={(changes) => confirm({ changes })}
          onCancel={cancel}
          cancelLabel={incomplete ? noLabel : w.back}
          saveLabel={yesLabel}
        />
      </EditSurface>
    )
  }

  if (savedRecurring) {
    if (recurringNow === null) {
      return <ItemLine {...spec.line} struck status={<StatusWord status="UNDONE" word={w.deleted} />} />
    }
    const item = recurringNow ?? savedRecurring
    const line = recurringNow ? { ...spec.line, ...recurringLine(recurringNow) } : spec.line
    const { status } = settled(draft, busy, undo, w)
    return (
      <>
        <ItemLine
          {...line}
          status={status}
          trailing={
            <span className="flex items-center gap-1">
              <EditButton onClick={() => setSheetOpen(true)} disabled={busy !== null} />
              {draft.undoable && !recurringNow && <UndoButton onClick={undo} busy={busy === "undo"} disabled={busy !== null} />}
            </span>
          }
        />
        {sheetOpen && (
          <RecurringSheet
            item={item}
            onClose={() => setSheetOpen(false)}
            onChanged={(next) => setRecurringNow(next)}
            onDeleted={() => {
              setRecurringNow(null)
              setSheetOpen(false)
            }}
          />
        )}
      </>
    )
  }

  if (draft.status !== "PROPOSED") {
    return <ItemLine {...spec.line} struck={draft.status === "UNDONE" || draft.status === "DISCARDED"} {...settled(draft, busy, undo, w)} />
  }

  return (
    <>
      <ItemLine {...spec.line} />
      <Buttons>
        <GhostButton onClick={discard} disabled={busy !== null}>
          {noLabel}
        </GhostButton>
        <GhostButton onClick={() => setEditing(true)} disabled={busy !== null}>
          {w.edit}
        </GhostButton>
        <PrimaryButton onClick={() => confirm()} disabled={busy !== null} busy={busy === "confirm"}>
          {yesLabel}
        </PrimaryButton>
      </Buttons>
    </>
  )
}

/** A small form for the fields one kind needs. Only changed values are sent. */
const FieldsEditor: FC<{
  fields: FieldSpec[]
  categories: Category[]
  busy: Busy
  onSave: (changes: DraftChanges) => void
  onCancel: () => void
  cancelLabel: string
  saveLabel?: string
}> = ({ fields, categories, busy, onSave, onCancel, cancelLabel, saveLabel }) => {
  const w = useWords()
  const id = useId()
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((field) => [field.key, field.initial])),
  )
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
    form.current?.scrollIntoView?.({ block: "nearest", behavior: motionAllowed() ? "smooth" : "auto" })
  }, [])

  const clean = (field: FieldSpec) => {
    const value = values[field.key] ?? ""
    return field.input === "amount" ? value.replace(/[,\s₹]/g, "") : value.trim()
  }
  const valid = (field: FieldSpec) => {
    const value = clean(field)
    if (!value) return !field.required
    if (field.input === "amount") return /^\d{1,12}(?:\.\d{1,2})?$/.test(value) && Number(value) > 0
    return true
  }
  const allValid = fields.every(valid)
  const firstMissing = fields.find((field) => !valid(field))?.key

  function submit(event?: FormEvent) {
    event?.preventDefault()
    if (!allValid || busy) return
    const changes: DraftChanges = {}
    for (const field of fields) {
      const value = clean(field)
      if (value === field.initial) continue
      if (field.key === "targetDate") changes.targetDate = value || null
      else if (field.key === "date") changes.date = new Date(`${value}T12:00:00`).toISOString()
      else if (field.key === "endDate") changes.endDate = value ? new Date(`${value}T12:00:00`).toISOString() : null
      else if (field.key === "frequency") changes.frequency = value as Frequency
      else if (field.key === "merchant") changes.merchant = value || null
      else if (field.key === "categoryId") changes.categoryId = value || null
      else changes[field.key] = value
    }
    onSave(changes)
  }

  return (
    <form
      ref={form}
      onSubmit={submit}
      onKeyDown={(event) => event.key === "Enter" && (event.metaKey || event.ctrlKey) && submit()}
      className="flex flex-col gap-3 scroll-mb-28"
    >
      <div className={`edit-fields grid gap-3 ${fields.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
        {fields.map((field, index) => (
          // An odd number of fields: the first takes the whole row.
          <div key={field.key} className={`edit-field ${fields.length % 2 === 1 && fields.length > 1 && index === 0 ? "col-span-2" : ""}`}>
            <label htmlFor={`${id}-${field.key}`} className={labelClass} style={labelStyle}>
              {field.label}
            </label>
            {field.input === "category" ? (
              <CategorySelect
                id={`${id}-${field.key}`}
                value={values[field.key] ?? ""}
                categories={categories}
                onChange={(value) => setValues((current) => ({ ...current, [field.key]: value }))}
                automatic={!field.required}
              />
            ) : field.input === "frequency" ? (
              <select
                id={`${id}-${field.key}`}
                value={values[field.key]}
                onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
                className="field w-full rounded-xl px-3 py-2"
              >
                {(Object.keys(FREQUENCY) as Frequency[]).map((value) => (
                  <option key={value} value={value}>
                    {FREQUENCY[value]}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={`${id}-${field.key}`}
                type={field.input === "date" ? "date" : "text"}
                inputMode={field.input === "amount" ? "decimal" : undefined}
                autoComplete="off"
                autoFocus={field.key === firstMissing}
                value={values[field.key]}
                min={field.input === "date" && !field.anyDate ? toDateInput(new Date().toISOString()) : undefined}
                placeholder={field.placeholder ?? (field.input === "amount" ? "₹0" : undefined)}
                aria-invalid={values[field.key] !== "" && !valid(field)}
                onChange={(event) => setValues({ ...values, [field.key]: event.target.value })}
                data-empty={(field.input === "date" && !values[field.key]) || undefined}
                className={`field w-full rounded-xl px-3 py-2 ${field.input === "amount" ? "tabular-nums" : ""}`}
              />
            )}
          </div>
        ))}
      </div>
      <Buttons>
        <GhostButton onClick={onCancel} disabled={busy !== null}>
          {cancelLabel}
        </GhostButton>
        <PrimaryButton type="submit" disabled={!allValid || busy !== null} busy={busy === "confirm"}>
          {saveLabel ?? w.save}
        </PrimaryButton>
      </Buttons>
    </form>
  )
}

const NEW = "__new__"

/**
 * The category select in an edit form, ending in "New category…": choosing
 * that swaps in a name field, and the category made is selected.
 */
/** Where money coming in usually belongs: offered first for income. */
const MONEY_IN = ["Salary", "Work", "Investment", "Finance", "Gifts", "Family", "Transfers", "Other"]

/** A category can hold this type: income only goes where money comes in, or in one the user made. */
function fitsType(type: TransactionKind, categoryId: string, categories: Category[]): boolean {
  if (type !== "INCOME" || !categoryId) return true
  const category = categories.find((item) => item.id === categoryId)
  return !category || Boolean(category.custom) || MONEY_IN.includes(category.name)
}

const CategorySelect: FC<{
  id: string
  value: string
  categories: Category[]
  onChange: (id: string) => void
  automatic?: boolean
  /** Income: the few categories money comes in under go first, the rest after. */
  moneyIn?: boolean
}> = ({ id, value, categories, onChange, automatic = false, moneyIn = false }) => {
  const w = useWords()
  const [adding, setAdding] = useState(false)
  const usualIn = MONEY_IN.flatMap((name) => categories.find((category) => category.name === name) ?? [])
  if (adding) {
    return (
      <NewCategory
        open
        onCancel={() => setAdding(false)}
        onMade={(category) => {
          onChange(category.id)
          setAdding(false)
        }}
      />
    )
  }
  return (
    <select
      id={id}
      value={value}
      onChange={(event) => {
        if (event.target.value === NEW) setAdding(true)
        else onChange(event.target.value)
      }}
      className="field w-full rounded-xl px-3 py-2"
    >
      {automatic && <option value="">Choose for me</option>}
      {moneyIn ? (
        <>
          <optgroup label="Money in">
            {usualIn.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Everything else">
            {categories
              .filter((category) => !usualIn.includes(category))
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
          </optgroup>
        </>
      ) : (
        categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))
      )}
      <option value={NEW}>+ {w.newCategory}…</option>
    </select>
  )
}

/* ---------- Edit, delete or add to something that exists ---------- */

const ChangeBody: FC<{ draft: Draft; mode: Mode } & ActionProps> = ({ draft, mode, busy, confirm, discard, undo }) => {
  const w = useWords()
  const candidates = draft.candidates ?? []
  const [chosen, setChosen] = useState<string | null>(candidates.length === 1 ? candidates[0]!.id : null)
  const needsAmount = mode === "add" && !(Number(draft.saving?.amount) > 0)
  const [amount, setAmount] = useState("")
  const groupId = useId()

  if (draft.status !== "PROPOSED") {
    const shown = candidates[0]
    if (!shown) return <DoneRow draft={draft} busy={busy} undo={undo} />
    return <CandidateLine kind={draft.kind} item={shown} struck={mode === "delete" && draft.status === "CONFIRMED"} {...settled(draft, busy, undo, w)} />
  }

  const cleanAmount = amount.replace(/[,\s₹]/g, "")
  const amountValid = /^\d{1,12}(?:\.\d{1,2})?$/.test(cleanAmount) && Number(cleanAmount) > 0
  const ready = chosen !== null && (!needsAmount || amountValid)

  function apply() {
    if (!ready) return
    const input: ConfirmInput = { choiceId: chosen! }
    if (needsAmount) input.changes = { amount: cleanAmount }
    confirm(input)
  }

  const from = candidates.find((candidate) => candidate.id === chosen) ?? null

  return (
    <>
      {candidates.length > 1 ? (
        <div role="radiogroup" aria-labelledby={`${groupId}-label`} className="flex flex-col gap-1">
          <p id={`${groupId}-label`} className="text-muted mb-1" style={{ fontSize: "var(--text-ui)" }}>
            {w.whichOne}
          </p>
          {candidates.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              role="radio"
              aria-checked={chosen === candidate.id}
              onClick={() => setChosen(candidate.id)}
              className="candidate rounded-xl px-2 py-2 text-left"
            >
              <CandidateLine
                kind={draft.kind}
                item={candidate}
                trailing={<span aria-hidden="true" className="candidate-dot shrink-0 rounded-full" />}
              />
            </button>
          ))}
        </div>
      ) : (
        candidates[0] && <CandidateLine kind={draft.kind} item={candidates[0]} />
      )}
      {mode === "update" && <ChangeList rows={changeRows(draft, from)} />}
      {mode === "add" &&
        (needsAmount ? (
          <div>
            <label htmlFor={`${groupId}-amount`} className={labelClass} style={labelStyle}>
              {w.amountSaved}
            </label>
            <input
              id={`${groupId}-amount`}
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && apply()}
              placeholder="₹0"
              aria-invalid={amount !== "" && !amountValid}
              className="field w-full rounded-xl px-3 py-2 tabular-nums"
            />
          </div>
        ) : (
          <ChangeList rows={[{ label: "Add", after: formatInr(draft.saving!.amount!) }]} />
        ))}
      <Buttons>
        <GhostButton onClick={discard} disabled={busy !== null}>
          {mode === "delete" ? w.keep : w.cancel}
        </GhostButton>
        <PrimaryButton onClick={apply} disabled={!ready || busy !== null} busy={busy === "confirm"} danger={mode === "delete"}>
          {mode === "delete" ? (draft.kind === "DELETE_RULE" ? w.remove : w.delete) : mode === "add" ? w.add : w.apply}
        </PrimaryButton>
      </Buttons>
    </>
  )
}

/** A candidate as a line, read according to the card's kind. */
const CandidateLine: FC<{ kind: DraftKind; item: Candidate; struck?: boolean; status?: ReactNode; trailing?: ReactNode }> = ({
  kind,
  item,
  struck,
  status,
  trailing,
}) => {
  if (kind.endsWith("_TRANSACTION")) return <TransactionLine {...(item as TransactionSummary)} struck={struck} status={status} trailing={trailing} />
  const line = kind.endsWith("_BUDGET")
    ? budgetLine(item as BudgetSummary)
    : kind.endsWith("_GOAL") || kind === "ADD_SAVING"
      ? goalLine(item as GoalSummary)
      : kind.endsWith("_RECURRING")
        ? recurringLine(item as RecurringSummary)
        : ruleLine(item as RuleSummary)
  return <ItemLine {...line} struck={struck} status={status} trailing={trailing} />
}

type ChangeRow = { label: string; before?: string; after: string }

function changeRows(draft: Draft, from: Candidate | null): ChangeRow[] {
  const changes = draft.changes ?? {}
  const rows: ChangeRow[] = []
  if (draft.kind === "UPDATE_GOAL") {
    const goal = from as GoalSummary | null
    if (changes.name) rows.push({ label: "Name", before: goal?.name, after: changes.name })
    if (changes.targetAmount) rows.push({ label: "Target", before: goal ? formatInr(goal.targetAmount) : undefined, after: formatInr(changes.targetAmount) })
    if (changes.targetDate !== undefined) {
      rows.push({
        label: "By",
        before: goal?.targetDate ? formatMonthYear(goal.targetDate) : undefined,
        after: changes.targetDate ? formatMonthYear(changes.targetDate) : "No date",
      })
    }
    if (changes.status) rows.push({ label: "Status", after: GOAL_STATUS[changes.status] })
    return rows
  }
  if (draft.kind === "UPDATE_RECURRING") {
    const r = from as RecurringSummary | null
    if (changes.amount) rows.push({ label: "Amount", before: r ? formatInr(r.amount) : undefined, after: formatInr(changes.amount) })
    if (changes.isActive !== undefined) rows.push({ label: "Status", after: changes.isActive ? "Running" : "Paused" })
    if (changes.nextRunDate) {
      rows.push({ label: "Next", before: r ? formatTransactionDate(r.nextRunDate) : undefined, after: formatTransactionDate(changes.nextRunDate) })
    }
    return rows
  }
  const t = from as TransactionSummary | null
  if (changes.amount) rows.push({ label: "Amount", before: t ? formatInr(t.amount) : undefined, after: formatInr(changes.amount) })
  if (changes.merchant !== undefined) rows.push({ label: "Name", before: t?.merchant ?? undefined, after: changes.merchant ?? "—" })
  if (changes.category !== undefined) rows.push({ label: "Category", before: t?.category ?? undefined, after: changes.category ?? "—" })
  if (changes.type) rows.push({ label: "Type", after: TYPES.find((type) => type.value === changes.type)?.label ?? changes.type })
  if (changes.date) rows.push({ label: "Date", before: t ? formatTransactionDate(t.date) : undefined, after: formatTransactionDate(changes.date) })
  return rows
}

const GOAL_STATUS = { ACTIVE: "Active", COMPLETED: "Done", ARCHIVED: "Archived" } as const

const ChangeList: FC<{ rows: ChangeRow[] }> = ({ rows }) => {
  if (rows.length === 0) return null
  return (
    <dl className="change-list rounded-xl px-3 py-2 flex flex-col gap-1" style={{ fontSize: "var(--text-ui)" }}>
      {rows.map((row) => (
        <div key={row.label} className="flex items-baseline gap-2">
          <dt className="text-muted w-20 shrink-0">{row.label}</dt>
          <dd className="text-foreground">
            {row.before && (
              <>
                <span className="text-muted line-through">{row.before}</span>
                <span aria-label=" changes to "> → </span>
              </>
            )}
            <span className="font-semibold">{row.after}</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * A saved transaction: one row. Its category is a chip to change it ("Set
 * category" when Milo couldn't place it), the rest of the row opens the
 * details, and after a change Milo offers to remember it for the merchant.
 */
const SavedTransaction: FC<
  { draft: Draft; fields: DraftFields; categories: Category[]; struck: boolean; busy: Busy; undo: () => void } & SavedProps
> = ({ draft, fields, categories, struck, busy, undo, onChange, onOpen, removed }) => {
  const w = useWords()
  const toast = useToast()
  const [moving, setMoving] = useState(false)
  const [ask, setAsk] = useState<{ merchant: string; category: string } | null>(null)
  const [rule, setRule] = useState<Draft | null>(null)
  const [ruleBusy, setRuleBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)

  const live = draft.status === "CONFIRMED" && Boolean(draft.transactionId) && !removed
  const pickable = live && fields.type === "EXPENSE" && categories.length > 0

  async function move(category: Category) {
    const previous = fields.categoryId
    setMoving(true)
    setFailed(null)
    try {
      onChange(await changeDraftCategory(draft.id, category.id))
      refreshFinancialData()
      haptic("save")
      setRule(null)
      setAsk(fields.merchant && !needsCategory(category.name) ? { merchant: fields.merchant, category: category.name } : null)
      toast.show(
        w.movedTo(category.name),
        previous && previous !== category.id
          ? {
              label: w.undo,
              onAction: () => {
                changeDraftCategory(draft.id, previous)
                  .then((back) => {
                    onChange(back)
                    refreshFinancialData()
                    haptic("undo")
                    setAsk(null)
                  })
                  .catch(() => toast.show("That didn't go through. Try again."))
              },
            }
          : undefined,
      )
    } catch (caught) {
      setFailed(caught instanceof ApiError ? caught.message : "That didn't go through. Try again.")
    } finally {
      setMoving(false)
    }
  }

  async function remember() {
    setRuleBusy(true)
    setFailed(null)
    try {
      setRule(await rememberDraftCategory(draft.id))
      haptic("save")
    } catch (caught) {
      setFailed(caught instanceof ApiError ? caught.message : "That didn't go through. Try again.")
    } finally {
      setRuleBusy(false)
    }
  }

  async function forget() {
    if (!rule) return
    setRuleBusy(true)
    try {
      await undoDraft(rule.id)
      haptic("undo")
      setRule(null)
      setAsk(null)
    } catch (caught) {
      setFailed(caught instanceof ApiError ? caught.message : "That didn't go through. Try again.")
    } finally {
      setRuleBusy(false)
    }
  }

  return (
    <>
      <TransactionLine
        {...fields}
        struck={struck}
        {...settled(draft, busy, undo, w)}
        categorySlot={
          pickable ? <CategoryPicker category={fields.category} categories={categories} disabled={moving || busy !== null} onPick={move} /> : undefined
        }
        onOpen={live && onOpen ? () => onOpen(draft) : undefined}
        openLabel={w.openDetails(fields.merchant ?? w.saved)}
      />
      {ask && live && !rule && (
        <div className="remember-row flex flex-wrap items-center gap-x-2 gap-y-2 pt-3">
          <p className="flex-1 min-w-[12rem] text-foreground" style={{ fontSize: "var(--text-ui)" }}>
            {w.alwaysAsk(ask.merchant, ask.category)}
          </p>
          <span className="flex items-center gap-1.5 ml-auto">
            <GhostButton onClick={() => setAsk(null)} disabled={ruleBusy} compact>
              {w.justOnce}
            </GhostButton>
            <PrimaryButton onClick={() => void remember()} disabled={ruleBusy} busy={ruleBusy}>
              {w.always}
            </PrimaryButton>
          </span>
        </div>
      )}
      {ask && rule && (
        <div className="remember-row flex items-center gap-2 pt-3" role="status">
          <p className="flex-1 flex items-center gap-1.5 text-muted" style={{ fontSize: "var(--text-ui)" }}>
            <span style={{ color: "var(--color-income)" }} aria-hidden="true">
              <Glyph name="check" size={14} />
            </span>
            {w.remembered(ask.merchant, ask.category)}
          </p>
          <UndoButton onClick={() => void forget()} busy={ruleBusy} disabled={ruleBusy} />
        </div>
      )}
      {failed && (
        <p role="alert" className="text-danger" style={{ fontSize: "var(--text-ui)" }}>
          {failed}
        </p>
      )}
    </>
  )
}

/* ---------- Small pieces ---------- */

const labelClass = "block text-muted mb-1"
const labelStyle = { fontSize: "var(--text-2xs)", letterSpacing: "var(--tracking-label)", textTransform: "uppercase" as const, fontWeight: 600 }

/**
 * A settled card is one row: what happened sits under the amount, and Undo
 * sits at the end of the row, so a quick save takes one line in the chat.
 */
function settled(draft: Draft, busy: Busy, undo: () => void, w: CardWords): { status: ReactNode; trailing?: ReactNode } {
  return {
    status: <StatusWord status={draft.status} word={statusWord(draft, w)} />,
    trailing:
      draft.status === "CONFIRMED" && draft.undoable ? (
        <UndoButton onClick={undo} busy={busy === "undo"} disabled={busy !== null} />
      ) : undefined,
  }
}

const StatusWord: FC<{ status: Draft["status"]; word: string }> = ({ status, word }) => (
  <span
    key={status}
    className="status-word shrink-0 flex items-center gap-1 font-semibold"
    style={{ fontSize: "var(--text-2xs)", color: status === "CONFIRMED" ? "var(--color-income)" : "var(--color-muted)" }}
  >
    {status === "CONFIRMED" && (
      <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )}
    {word}
  </span>
)

/** After the card is settled, when there's no line to put the status on. */
const DoneRow: FC<{ draft: Draft; busy: Busy; undo: () => void }> = ({ draft, busy, undo }) => {
  const w = useWords()
  return (
    <StatusRow status={draft.status} word={statusWord(draft, w)}>
      {draft.status === "CONFIRMED" && draft.undoable && (
        <UndoButton onClick={undo} busy={busy === "undo"} disabled={busy !== null} />
      )}
    </StatusRow>
  )
}

const StatusRow: FC<{ status: Draft["status"]; word: string; children?: ReactNode }> = ({ status, word, children }) => (
  <div key={status} className="status-row flex items-center justify-between gap-2">
    <span
      className="flex items-center gap-1.5 font-semibold"
      style={{
        fontSize: "var(--text-ui)",
        color: status === "CONFIRMED" ? "var(--color-income)" : "var(--color-muted)",
      }}
    >
      {status === "CONFIRMED" && (
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      {word}
    </span>
    {children}
  </div>
)

/** A card's actions. In a phone sheet they become one row: the quiet choice as text, the main one wide. */
const Buttons: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="card-buttons flex items-center justify-end gap-2">{children}</div>
)

/** Undo as an icon: a curved arrow back. The word stays its name for screen readers and the tooltip. */
/** Opens what a saved card made, to change it: the same sheet as in a list. */
const EditButton: FC<{ onClick: () => void; disabled?: boolean }> = ({ onClick, disabled }) => {
  const w = useWords()
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={w.edit}
      title={w.edit}
      className="undo-button shrink-0 rounded-full flex items-center justify-center disabled:opacity-60"
    >
      <svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true">
        <path
          d="M12.5 4.5l3 3L8 15H5v-3l7.5-7.5zM11 6l3 3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  )
}

const UndoButton: FC<{ onClick: () => void; busy: boolean; disabled?: boolean }> = ({ onClick, busy, disabled }) => {
  const w = useWords()
  const label = busy ? w.undoing : w.undo
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={w.undo}
      className="undo-button shrink-0 rounded-full flex items-center justify-center disabled:opacity-60"
    >
      {busy ? (
        <span className="spinner" aria-hidden="true" />
      ) : (
        <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
          <path
            d="M7.5 5L4 8.5 7.5 12M4.5 8.5h7a4.5 4.5 0 0 1 0 9H9"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </button>
  )
}

const GhostButton: FC<{ onClick: () => void; disabled?: boolean; compact?: boolean; children: ReactNode }> = ({
  onClick,
  disabled,
  compact,
  children,
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`btn-ghost rounded-xl font-semibold disabled:opacity-60 ${compact ? "px-2.5 py-1" : "px-3.5 py-2"}`}
    style={{ fontSize: "var(--text-ui)" }}
  >
    {children}
  </button>
)

const PrimaryButton: FC<{
  onClick?: () => void
  type?: "button" | "submit"
  disabled?: boolean
  busy?: boolean
  danger?: boolean
  children: ReactNode
}> = ({ onClick, type = "button", disabled, busy, danger, children }) => {
  const w = useWords()
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`${danger ? "btn-danger" : "btn-primary"} rounded-xl px-4 py-2 font-semibold disabled:opacity-60`}
      style={{ fontSize: "var(--text-ui)" }}
    >
      {busy ? (danger ? w.deleting : w.saving) : children}
    </button>
  )
}
