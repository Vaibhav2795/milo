import type { StoredPart } from "../assistant/assistant.js"
import type {
  BudgetSummary,
  CreateGoalPayload,
  GoalSummary,
  RecurringFields,
  RecurringSummary,
  RuleSummary,
  TransactionFields,
  TransactionSummary,
} from "../assistant/draft-kinds.js"
import type { DraftView } from "../assistant/drafts.js"
import type { ReplyLanguage } from "../assistant/language.js"
import { formatInr, pick } from "../assistant/replies.js"

/**
 * Milo's replies for Telegram: the same answers the web app gets, written out
 * as text. Cards that wait for a decision become messages with buttons.
 */

export type InlineButton = { text: string; callback_data: string } | { text: string; url: string }

export type TelegramOut = { text: string; buttons?: InlineButton[][] }

/** Telegram refuses messages over 4096 characters. */
const MAX_TEXT = 4000

type ListPart = Exclude<StoredPart, { type: "drafts" }>

/** The reply line, then any lists or summaries it carries, as one message. */
export function renderReply(content: string, parts: StoredPart[], webUrl: string): string {
  const blocks = [content.trim(), ...parts.filter((part): part is ListPart => part.type !== "drafts").map((part) => renderPart(part, webUrl))]
  return clip(blocks.filter(Boolean).join("\n\n"))
}

function renderPart(part: ListPart, webUrl: string): string {
  switch (part.type) {
    case "summary": {
      const month = new Date(Date.UTC(part.year, part.month - 1, 1)).toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })
      const lines = [
        month,
        `Income ${formatInr(part.income)}`,
        `Spent ${formatInr(part.expenses)}`,
        ...(Number(part.transfers) > 0 ? [`Transfers ${formatInr(part.transfers)}`] : []),
        `Saved ${formatInr(part.netSavings)}`,
      ]
      if (part.categories.length > 0) {
        lines.push("", "Where it went:", ...part.categories.map((category) => `• ${category.name} ${formatInr(category.amount)}`))
      }
      return lines.join("\n")
    }
    case "transactions": {
      if (part.items.length === 0) return "No transactions."
      const lines = part.items.slice(0, 15).map(transactionLine)
      const more = part.total - Math.min(part.items.length, 15)
      if (more > 0) lines.push(`…and ${more} more in Milo: ${chatUrl(webUrl)}`)
      return lines.join("\n")
    }
    case "budgets":
      return part.items.length === 0
        ? "No budgets yet."
        : part.items.map((budget) => `${budget.category}: ${formatInr(budget.spent)} of ${formatInr(budget.amount)} (${Math.round(budget.percentage)}%)`).join("\n")
    case "goals":
      return part.items.length === 0
        ? "No goals yet."
        : part.items.map((goal) => `${goal.name}: ${formatInr(goal.saved)} of ${formatInr(goal.targetAmount)} (${Math.round(goal.percentage)}%)`).join("\n")
    case "recurring":
      return part.items.length === 0 ? "No repeating payments." : part.items.map(recurringLine).join("\n")
    case "rules":
      return part.items.length === 0 ? "No merchant rules." : part.items.map((rule) => `${rule.merchant} → ${rule.category}`).join("\n")
    case "insights":
      return part.items.map((insight) => `• ${insight.title}: ${insight.description}`).join("\n")
    default:
      // A card type Telegram doesn't know yet (a thumbnail of a sent photo): nothing to write.
      return ""
  }
}

/** One card: what it is, where it stands, and the buttons for what can happen next. */
export function renderDraft(view: DraftView, language: ReplyLanguage, webUrl: string): TelegramOut {
  const w = words(language)
  const lines = describe(view)
  const status = statusLine(view, w)
  const text = clip([...lines, ...(status ? ["", status] : [])].join("\n"))

  if (view.status === "CONFIRMED") {
    return view.undoable ? { text, buttons: [[{ text: w.undo, callback_data: callback("undo", view.id) }]] } : { text }
  }
  if (view.status !== "PROPOSED") return { text }

  // Something only the app can fill in (an amount, a name): send them there.
  if (incomplete(view)) {
    return { text: `${text}\n\n${w.finishInApp}`, buttons: [[{ text: w.openMilo, url: chatUrl(webUrl) }]] }
  }

  const candidates = candidatesOf(view)
  if (candidates.length > 1) {
    return {
      text: `${text}\n\n${w.pickOne}`,
      buttons: [
        ...candidates.slice(0, 8).map((candidate, index) => [{ text: clipLabel(candidate.label), callback_data: callback("pick", view.id, index) }]),
        [{ text: w.discard, callback_data: callback("discard", view.id) }],
      ],
    }
  }

  const yes = view.kind === "RECURRING_DUE" ? w.paid : w.save
  const no = view.kind === "RECURRING_DUE" ? w.notPaid : w.discard
  return {
    text,
    buttons: [[
      { text: yes, callback_data: callback("save", view.id) },
      { text: no, callback_data: callback("discard", view.id) },
    ]],
  }
}

// ---------- Buttons ----------

export type CardAction =
  | { action: "save" | "discard" | "undo"; draftId: string }
  | { action: "pick"; draftId: string; index: number }

const CODES = { save: "s", discard: "x", undo: "u", pick: "p" } as const

/** Short enough for Telegram's 64-byte limit on a button's data. */
function callback(action: keyof typeof CODES, draftId: string, index?: number): string {
  return ["d", CODES[action], draftId, ...(index === undefined ? [] : [String(index)])].join(":")
}

export function parseCardAction(data: string | undefined): CardAction | null {
  const match = /^d:([sxup]):([0-9a-f-]{36})(?::(\d{1,2}))?$/i.exec(data ?? "")
  if (!match) return null
  const [, code, draftId] = match
  if (code === "p") return match[3] === undefined ? null : { action: "pick", draftId: draftId!, index: Number(match[3]) }
  if (match[3] !== undefined) return null
  const action = code === "s" ? "save" : code === "x" ? "discard" : "undo"
  return { action, draftId: draftId! }
}

/** The candidate a "which one?" button picked, as confirm expects it. */
export function candidateId(view: DraftView, index: number): string | null {
  return candidatesOf(view)[index]?.id ?? null
}

// ---------- What each card says ----------

function describe(view: DraftView): string[] {
  const p = view as DraftView & Record<string, unknown>
  switch (view.kind) {
    case "CREATE_TRANSACTION":
      return [transactionLine(p.transaction as TransactionFields)]
    case "UPDATE_TRANSACTION": {
      const candidates = p.candidates as TransactionSummary[]
      return [`Change ${candidates.length === 1 ? transactionLine(candidates[0]!) : "a transaction"}`, `→ ${changeLine(p.changes as Partial<TransactionFields>)}`]
    }
    case "DELETE_TRANSACTION": {
      const candidates = p.candidates as TransactionSummary[]
      return [`Delete ${candidates.length === 1 ? transactionLine(candidates[0]!) : "a transaction"}`]
    }
    case "SET_BUDGET": {
      const budget = p.budget as { category: string; amount: string }
      return [`Budget · ${budget.category} · ${formatInr(budget.amount)} a month`]
    }
    case "DELETE_BUDGET": {
      const candidates = p.candidates as BudgetSummary[]
      return [`Delete the ${candidates.length === 1 ? `${candidates[0]!.category} ` : ""}budget`]
    }
    case "CREATE_GOAL": {
      const goal = p.goal as CreateGoalPayload["goal"]
      return [
        [`Goal · ${goal.name ?? "?"}`, goal.targetAmount ? formatInr(goal.targetAmount) : null, goal.targetDate ? `by ${day(goal.targetDate)}` : null]
          .filter(Boolean)
          .join(" · "),
      ]
    }
    case "UPDATE_GOAL": {
      const candidates = p.candidates as GoalSummary[]
      const changes = p.changes as { name?: string; targetAmount?: string; targetDate?: string | null; status?: string }
      const parts = [
        changes.name && `name ${changes.name}`,
        changes.targetAmount && `target ${formatInr(changes.targetAmount)}`,
        changes.targetDate !== undefined && (changes.targetDate ? `by ${day(changes.targetDate)}` : "no date"),
        changes.status && changes.status.toLowerCase(),
      ].filter(Boolean)
      return [`Change goal ${candidates.length === 1 ? candidates[0]!.name : ""}`.trim(), `→ ${parts.join(", ")}`]
    }
    case "DELETE_GOAL": {
      const candidates = p.candidates as GoalSummary[]
      return [`Delete goal ${candidates.length === 1 ? candidates[0]!.name : ""}`.trim()]
    }
    case "ADD_SAVING": {
      const candidates = p.candidates as GoalSummary[]
      const saving = p.saving as { amount: string | null }
      const amount = saving.amount ? formatInr(saving.amount) : "money"
      return [`Add ${amount} to ${candidates.length === 1 ? candidates[0]!.name : "a goal"}`]
    }
    case "CREATE_RECURRING": {
      const r = p.recurring as RecurringFields
      const ends = r.endDate ? ` · until ${day(r.endDate)}` : ""
      return [`Repeats ${r.frequency.toLowerCase()} · ${r.merchant ?? "?"} · ${r.amount ? signed(r.type, r.amount) : "?"} · from ${day(r.startDate)}${ends}`]
    }
    case "UPDATE_RECURRING": {
      const candidates = p.candidates as RecurringSummary[]
      const changes = p.changes as { amount?: string; isActive?: boolean; nextRunDate?: string }
      const parts = [
        changes.amount && formatInr(changes.amount),
        changes.isActive === false && "pause",
        changes.isActive === true && "resume",
        changes.nextRunDate && `next on ${day(changes.nextRunDate)}`,
      ].filter(Boolean)
      return [`Change ${candidates.length === 1 ? recurringLine(candidates[0]!) : "a repeating payment"}`, `→ ${parts.join(", ")}`]
    }
    case "DELETE_RECURRING": {
      const candidates = p.candidates as RecurringSummary[]
      return [`Stop ${candidates.length === 1 ? recurringLine(candidates[0]!) : "a repeating payment"}`]
    }
    case "RECURRING_DUE": {
      const r = p.recurring as RecurringSummary
      const paid = p.paid as { amount: string; date: string } | undefined
      return paid
        ? [`${r.merchant ?? "Payment"} · ${formatInr(paid.amount)} paid on ${day(paid.date)}`]
        : [`${r.merchant ?? "Payment"} (${formatInr(r.amount)}) was due ${day(p.due as string)}. Did you pay it?`]
    }
    case "SET_RULE": {
      const rule = p.rule as { merchant: string; category: string }
      return [`Always file ${rule.merchant} under ${rule.category}`]
    }
    case "DELETE_RULE": {
      const candidates = p.candidates as RuleSummary[]
      return [`Forget the rule for ${candidates.length === 1 ? candidates[0]!.merchant : "a merchant"}`]
    }
    case "CREATE_CATEGORY": {
      const category = p.category as { name: string }
      return [`New category · ${category.name}`]
    }
    default:
      return [view.english ?? "A change"]
  }
}

type Words = ReturnType<typeof words>

function statusLine(view: DraftView, w: Words): string | null {
  if (view.status === "CONFIRMED") return view.kind === "RECURRING_DUE" ? `✓ ${w.paid}` : `✓ ${w.saved}`
  if (view.status === "DISCARDED") return view.kind === "RECURRING_DUE" ? `– ${w.notPaid}` : `– ${w.discarded}`
  if (view.status === "UNDONE") return `↺ ${w.undone}`
  return null
}

function incomplete(view: DraftView): boolean {
  const p = view as DraftView & Record<string, unknown>
  switch (view.kind) {
    case "CREATE_TRANSACTION": {
      const t = p.transaction as TransactionFields
      return !t.amount || Number(t.amount) <= 0
    }
    case "ADD_SAVING":
      return !(p.saving as { amount: string | null }).amount
    case "CREATE_GOAL": {
      const goal = p.goal as CreateGoalPayload["goal"]
      return !goal.name || !goal.targetAmount
    }
    case "CREATE_RECURRING":
      return !(p.recurring as RecurringFields).amount
    default:
      return false
  }
}

function candidatesOf(view: DraftView): { id: string; label: string }[] {
  const candidates = (view as DraftView & { candidates?: unknown }).candidates
  if (!Array.isArray(candidates)) return []
  return candidates.map((candidate: Record<string, unknown>) => ({
    id: String(candidate.id),
    label:
      "date" in candidate
        ? transactionLine(candidate as TransactionSummary)
        : "targetAmount" in candidate
          ? String(candidate.name)
          : "nextRunDate" in candidate
            ? recurringLine(candidate as RecurringSummary)
            : "spent" in candidate
              ? String(candidate.category)
              : String(candidate.merchant ?? candidate.name ?? candidate.id),
  }))
}

// ---------- Lines ----------

function transactionLine(t: Pick<TransactionSummary, "type" | "amount" | "merchant" | "category" | "date">): string {
  return [signed(t.type, t.amount), t.merchant, t.category, t.date ? day(t.date) : null].filter(Boolean).join(" · ")
}

function recurringLine(r: RecurringSummary): string {
  const paused = r.isActive ? "" : " (paused)"
  const ends = r.endDate ? ` · ends ${day(r.endDate)}` : ""
  return `${r.merchant ?? "Payment"} · ${signed(r.type, r.amount)} · ${r.frequency.toLowerCase()} · next ${day(r.nextRunDate)}${ends}${paused}`
}

function changeLine(changes: Partial<TransactionFields>): string {
  const parts = [
    changes.amount && formatInr(changes.amount),
    changes.type && changes.type.toLowerCase(),
    changes.merchant && changes.merchant,
    changes.category && changes.category,
    changes.date && day(changes.date),
    changes.note && `“${changes.note}”`,
  ].filter(Boolean)
  return parts.join(", ") || "no changes"
}

function signed(type: string, amount: string): string {
  if (type === "INCOME") return `+${formatInr(amount)}`
  if (type === "TRANSFER") return `→ ${formatInr(amount)}`
  return `−${formatInr(amount)}`
}

/** "2026-12-08" → "8 Dec", with the year when it isn't this one. */
function day(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return value
  const [, year, month, date] = match
  const label = new Date(Date.UTC(Number(year), Number(month) - 1, Number(date))).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
  return Number(year) === new Date().getUTCFullYear() ? label : `${label} ${year}`
}

function chatUrl(webUrl: string): string {
  return `${webUrl.replace(/\/$/, "")}/chat`
}

function clip(text: string): string {
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT - 1)}…` : text
}

function clipLabel(label: string): string {
  return label.length > 48 ? `${label.slice(0, 47)}…` : label
}

function words(language: ReplyLanguage) {
  return {
    save: pick(language, { ENGLISH: "Save", HINDI: "सेव करें", HINGLISH: "Save karo" }),
    discard: pick(language, { ENGLISH: "Discard", HINDI: "रहने दें", HINGLISH: "Rehne do" }),
    undo: pick(language, { ENGLISH: "Undo", HINDI: "वापस लें", HINGLISH: "Undo" }),
    paid: pick(language, { ENGLISH: "Paid", HINDI: "भुगतान हो गया", HINGLISH: "Pay kar diya" }),
    notPaid: pick(language, { ENGLISH: "Not paid", HINDI: "भुगतान नहीं हुआ", HINGLISH: "Pay nahi kiya" }),
    saved: pick(language, { ENGLISH: "Saved", HINDI: "सेव हो गया", HINGLISH: "Save ho gaya" }),
    discarded: pick(language, { ENGLISH: "Discarded", HINDI: "छोड़ दिया", HINGLISH: "Chhod diya" }),
    undone: pick(language, { ENGLISH: "Undone", HINDI: "वापस ले लिया", HINGLISH: "Undo ho gaya" }),
    pickOne: pick(language, { ENGLISH: "Which one?", HINDI: "कौन सा?", HINGLISH: "Kaunsa?" }),
    openMilo: pick(language, { ENGLISH: "Open Milo", HINDI: "Milo खोलें", HINGLISH: "Milo kholo" }),
    finishInApp: pick(language, {
      ENGLISH: "Something's missing. Fill it in on Milo.",
      HINDI: "कुछ जानकारी बाकी है। Milo पर भरें।",
      HINGLISH: "Kuch detail baaki hai. Milo par bhar do.",
    }),
  }
}
