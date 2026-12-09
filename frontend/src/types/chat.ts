export type WebChatRole = "USER" | "ASSISTANT"

export type TransactionKind = "EXPENSE" | "INCOME" | "TRANSFER"

/** A transaction as a card shows it. */
export type TransactionSummary = {
  id: string
  type: TransactionKind
  amount: string
  merchant: string | null
  category: string | null
  date: string
}

export type TransactionsQuery = {
  merchant?: string
  categoryId?: string
  type?: TransactionKind
  dateFrom?: string
  dateTo?: string
  minAmount?: string
  maxAmount?: string
  sortBy: "DATE_DESC" | "DATE_ASC" | "AMOUNT_DESC" | "AMOUNT_ASC"
}

export type TransactionsPage = { items: TransactionSummary[]; total: number; hasMore: boolean }

export type DraftFields = {
  type: TransactionKind
  amount: string
  merchant: string | null
  categoryId: string | null
  category: string | null
  date: string
  note: string | null
}

export type DraftStatus = "PROPOSED" | "CONFIRMED" | "DISCARDED" | "UNDONE"

export type Frequency = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"

export type BudgetSummary = { id: string; category: string; amount: string; spent: string; percentage: number }

export type GoalSummary = {
  id: string
  name: string
  targetAmount: string
  saved: string
  percentage: number
  targetDate: string | null
  status: "ACTIVE" | "COMPLETED" | "ARCHIVED"
}

export type RecurringSummary = {
  id: string
  type: TransactionKind
  amount: string
  merchant: string | null
  category: string | null
  frequency: Frequency
  nextRunDate: string
  /** The last payment's date (an EMI's final instalment), or null; missing on older messages. */
  endDate?: string | null
  isActive: boolean
}

/** `id` is the merchant's match key, not a uuid. */
export type RuleSummary = { id: string; merchant: string; category: string }

export type Insight = { type: string; title: string; description: string }

export type DraftKind =
  | "CREATE_TRANSACTION"
  | "UPDATE_TRANSACTION"
  | "DELETE_TRANSACTION"
  | "SET_BUDGET"
  | "DELETE_BUDGET"
  | "CREATE_GOAL"
  | "UPDATE_GOAL"
  | "DELETE_GOAL"
  | "ADD_SAVING"
  | "CREATE_RECURRING"
  | "UPDATE_RECURRING"
  | "DELETE_RECURRING"
  | "SET_RULE"
  | "DELETE_RULE"
  | "CREATE_CATEGORY"
  /** A repeating payment's day came: did the user pay it? */
  | "RECURRING_DUE"

export type Candidate = TransactionSummary | BudgetSummary | GoalSummary | RecurringSummary | RuleSummary

/** Something Milo understood: saved already (CONFIRMED) or waiting for the user (PROPOSED). */
export type Draft = {
  id: string
  kind: DraftKind
  status: DraftStatus
  /** Whether Undo is offered (a confirmed change of a kind that can be taken back). */
  undoable?: boolean
  transactionId: string | null
  /** How Milo understood the message, in English. Null when no AI was needed. */
  english: string | null
  transaction?: DraftFields
  candidates?: Candidate[]
  /** What an edit changes; the fields depend on the kind. */
  changes?: Partial<DraftFields> & {
    name?: string
    targetAmount?: string
    targetDate?: string | null
    status?: GoalSummary["status"]
    isActive?: boolean
    nextRunDate?: string
  }
  budget?: { categoryId: string; category: string; amount: string }
  goal?: { name: string | null; targetAmount: string | null; targetDate: string | null }
  saving?: { amount: string | null; note: string | null }
  recurring?: {
    type: TransactionKind
    amount: string | null
    merchant: string | null
    categoryId: string | null
    category: string | null
    frequency: Frequency
    startDate: string
    endDate?: string | null
  }
  rule?: { merchant: string; categoryId: string; category: string }
  /** RECURRING_DUE: the day it was due, and what was recorded once paid. */
  due?: string
  paid?: { amount: string; date: string }
  /** A category the user made; `id`, `glyph` and `tone` once it exists. */
  category?: { name: string; id?: string; glyph?: string; tone?: string }
  /** What a budget or rule was before this change, or null when it is new. */
  previous?: { amount?: string; category?: string } | null
  /** What was made once saved (a repeating payment's summary, a goal's, …); its shape depends on the kind. */
  result?: unknown
}

export type ChatPart =
  | { type: "drafts"; drafts: Draft[] }
  | {
      type: "summary"
      year: number
      month: number
      income: string
      expenses: string
      transfers: string
      netSavings: string
      /** The biggest categories of spending, largest first (missing on older messages). */
      categories?: { name: string; amount: string }[]
    }
  | {
      type: "transactions"
      items: TransactionSummary[]
      total: number
      hasMore: boolean
      /** The list's filters, to ask for the rest of it (missing on older messages). */
      query?: TransactionsQuery
    }
  | { type: "budgets"; items: BudgetSummary[] }
  | { type: "goals"; items: GoalSummary[] }
  | { type: "recurring"; items: RecurringSummary[] }
  | { type: "rules"; items: RuleSummary[] }
  | { type: "insights"; items: Insight[] }
  /** On the user's own message: a thumbnail of the photo they sent. */
  | { type: "image"; thumb: string }

export type WebChatMessage = {
  id: string
  role: WebChatRole
  content: string
  parts?: ChatPart[]
  /** The language of Milo's reply (ENGLISH, HINDI, HINGLISH); cards use it for their words. */
  language?: string | null
  createdAt: string
}

export type WebChatReply = {
  conversation: {
    id: string
    channel: "WEB"
  }
  userMessage: WebChatMessage
  assistantMessage: WebChatMessage
}

export type WebChatHistory = {
  conversation: { id: string; channel: "WEB" } | null
  messages: WebChatMessage[]
  /** Whether there are older messages than these. */
  hasMore?: boolean
}

/** Edits made on a card before confirming. */
export type DraftChanges = {
  type?: TransactionKind
  amount?: string
  merchant?: string | null
  categoryId?: string | null
  date?: string
  note?: string | null
  /** A goal's name. */
  name?: string
  /** A goal's date, YYYY-MM-DD, or null to clear it. */
  targetDate?: string | null
  /** How often a repeating payment runs. */
  frequency?: Frequency
  /** A repeating payment's last date, or null to clear it. */
  endDate?: string | null
}

/** What a card sends when confirming. */
export type ConfirmInput = { changes?: DraftChanges; choiceId?: string }
