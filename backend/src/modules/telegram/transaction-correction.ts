import type {
  CreateMerchantRuleIntent,
  DeleteMerchantRuleIntent,
  DeleteTransactionIntent,
  GetMerchantRulesIntent,
  UpdateTransactionIntent,
} from "../ai/ai.types.js"
import { categoryService, merchantRuleService, pendingActionService, preferencesService, transactionService } from "../index.js"
import type { DisambiguationPayload } from "../pending-actions/pending-action.types.js"
import { normalizeMerchant } from "../transaction-input/merchant-normalizer.js"

type ReplyLanguage = "ENGLISH" | "HINDI" | "HINGLISH"

type TransactionRecord = {
  id: string
  userId: string
  type: "EXPENSE" | "INCOME" | "TRANSFER"
  amount: { toString(): string }
  merchant: string | null
  description: string | null
  transactionDate: Date
  source: string
  sourceMessageId: string | null
  rawInput: string | null
  category: { id: string; name: string } | null
}

export async function updateTransactionReply(
  intent: UpdateTransactionIntent,
  userId: string,
  chatId: string,
) {
  const language = await savedLanguage(userId, intent.language)
  const amount = normalizeAmount(intent.changes.amount)

  if (intent.changes.amount != null && !amount) {
    return invalidAmountReply(language)
  }

  const category = intent.changes.category
    ? await findCategory(intent.changes.category)
    : undefined

  if (intent.changes.category && !category) {
    return missingCategoryReply(language, intent.changes.category)
  }

  const match = await findTransactions(userId, intent.transactionId, intent.target)

  if (match.status === "none") {
    await clearChoice(userId, chatId)
    return noneReply(language, intent.target.merchant)
  }

  if (match.status === "many") {
    const shown = match.records.slice(0, 5)
    await rememberChoice(userId, chatId, {
      operation: "UPDATE_TRANSACTION",
      changes: {
        amount,
        merchant: intent.changes.merchant,
        categoryId: category?.id,
        type: intent.changes.type,
        description: intent.changes.description,
        transactionDate: intent.changes.transactionDate,
      },
      candidateIds: shown.map((record) => record.id),
      candidateDates: shown.map((record) => record.transactionDate.toISOString()),
    })
    return manyReply(language, match.records, intent.target.merchant)
  }

  await clearChoice(userId, chatId)
  const current = match.record
  const merchant = intent.changes.merchant
    ? normalizeMerchant(intent.changes.merchant) ?? intent.changes.merchant.trim()
    : undefined

  const updated = await transactionService.updateTransaction(userId, current.id, {
    ...(amount ? { amount } : {}),
    ...(merchant ? { merchant } : {}),
    ...(category ? { categoryId: category.id } : {}),
    ...(intent.changes.type ? { type: intent.changes.type } : {}),
    ...(intent.changes.description ? { description: intent.changes.description } : {}),
    ...(intent.changes.transactionDate
      ? { transactionDate: new Date(intent.changes.transactionDate) }
      : {}),
  })

  if (!updated) {
    return noneReply(language, intent.target.merchant)
  }

  return updatedReply(language, updated.merchant ?? current.merchant ?? "transaction", amount)
}

export async function deleteTransactionReply(
  intent: DeleteTransactionIntent,
  userId: string,
  chatId: string,
) {
  const language = await savedLanguage(userId, intent.language)
  const match = await findTransactions(userId, intent.transactionId, intent.target)

  if (match.status === "none") {
    await clearChoice(userId, chatId)
    return noneReply(language, intent.target.merchant)
  }

  if (match.status === "many") {
    const shown = match.records.slice(0, 5)
    await rememberChoice(userId, chatId, {
      operation: "DELETE_TRANSACTION",
      changes: {},
      candidateIds: shown.map((record) => record.id),
      candidateDates: shown.map((record) => record.transactionDate.toISOString()),
    })
    return manyReply(language, match.records, intent.target.merchant)
  }

  await clearChoice(userId, chatId)

  const current = match.record
  const deleted = await transactionService.deleteTransaction(userId, current.id)

  if (!deleted) {
    return noneReply(language, intent.target.merchant)
  }

  const merchant = current.merchant ?? "transaction"
  const amount = formatInr(current.amount.toString())

  if (language === "HINDI") {
    return `${amount} ${merchant} transaction हटा दिया।`
  }

  if (language === "HINGLISH") {
    return `${amount} ${merchant} transaction delete kar diya.`
  }

  return `Deleted the ${amount} ${merchant} transaction.`
}

export async function createMerchantRuleReply(intent: CreateMerchantRuleIntent, userId: string) {
  const language = await savedLanguage(userId, intent.language)
  const category = await findCategory(intent.category)

  if (!category) {
    return missingCategoryReply(language, intent.category)
  }

  const saved = await merchantRuleService.upsertRule({
    userId,
    merchant: intent.merchant,
    categoryId: category.id,
  })

  if (!saved) {
    return missingCategoryReply(language, intent.category)
  }

  const merchant = saved.canonicalMerchant
  const name = saved.category.name

  if (language === "HINDI") {
    return `${merchant} को ${name} याद रखूँगा।`
  }

  if (language === "HINGLISH") {
    return `${merchant} ko ${name} yaad rakhunga.`
  }

  return `I'll remember ${merchant} as ${name}.`
}

export async function deleteMerchantRuleReply(intent: DeleteMerchantRuleIntent, userId: string) {
  const language = await savedLanguage(userId, intent.language)
  const merchant = normalizeMerchant(intent.merchant) ?? intent.merchant.trim()
  const deleted = await merchantRuleService.deleteRule(userId, merchant)

  if (!deleted) {
    if (language === "HINDI") {
      return `${merchant} का कोई merchant rule नहीं मिला।`
    }

    if (language === "HINGLISH") {
      return `${merchant} ka koi merchant rule nahi mila.`
    }

    return `I don't have a merchant rule for ${merchant}.`
  }

  if (language === "HINDI") {
    return `${merchant} का merchant rule हटा दिया।`
  }

  if (language === "HINGLISH") {
    return `${merchant} ka merchant rule hata diya.`
  }

  return `Forgot the merchant rule for ${merchant}.`
}

export async function listMerchantRulesReply(intent: GetMerchantRulesIntent, userId: string) {
  const language = await savedLanguage(userId, intent.language)
  const rules = await merchantRuleService.listRules(userId)

  if (rules.length === 0) {
    if (language === "HINDI") {
      return "अभी कोई merchant rule नहीं है।"
    }

    if (language === "HINGLISH") {
      return "Abhi koi merchant rule nahi hai."
    }

    return "You don't have any merchant rules."
  }

  const lines = rules.map((rule) => `• ${rule.canonicalMerchant} → ${rule.category.name}`)
  const title =
    language === "HINDI"
      ? "आपके merchant rules:"
      : language === "HINGLISH"
        ? "Aapke merchant rules:"
        : "Your merchant rules:"

  return [title, "", ...lines].join("\n")
}

async function findTransactions(
  userId: string,
  transactionId: string | null | undefined,
  target: UpdateTransactionIntent["target"],
): Promise<
  | { status: "none" }
  | { status: "one"; record: TransactionRecord }
  | { status: "many"; records: TransactionRecord[] }
> {
  if (transactionId) {
    const record = await transactionService.getTransactionById(userId, transactionId)

    return record ? { status: "one", record: record as TransactionRecord } : { status: "none" }
  }

  const listed = await transactionService.getTransactions({ userId, page: 1, limit: 100 })
  const matches = listed.transactions.filter((transaction) => matchesTarget(transaction, target))

  if (target.latest && matches.length > 0) {
    const latest = [...matches].sort(
      (left, right) => right.transactionDate.getTime() - left.transactionDate.getTime(),
    )[0]

    return latest ? { status: "one", record: latest as TransactionRecord } : { status: "none" }
  }

  if (matches.length === 0) {
    return { status: "none" }
  }

  if (matches.length === 1) {
    return { status: "one", record: matches[0] as TransactionRecord }
  }

  return { status: "many", records: matches as TransactionRecord[] }
}

function matchesTarget(
  transaction: {
    amount: { toString(): string }
    merchant: string | null
    description: string | null
    type: string
    transactionDate: Date
    category: { name: string } | null
  },
  target: UpdateTransactionIntent["target"],
) {
  if (target.merchant && !sameText(transaction.merchant, target.merchant)) {
    return false
  }

  if (target.amount && !sameAmount(transaction.amount.toString(), target.amount)) {
    return false
  }

  if (target.category && !sameText(transaction.category?.name, target.category)) {
    return false
  }

  if (target.type && transaction.type !== target.type) {
    return false
  }

  if (target.description && !sameText(transaction.description, target.description)) {
    return false
  }

  if (target.transactionDate) {
    const wanted = new Date(target.transactionDate)

    if (transaction.transactionDate.toISOString().slice(0, 10) !== wanted.toISOString().slice(0, 10)) {
      return false
    }
  }

  return Boolean(
    target.merchant ||
      target.amount ||
      target.category ||
      target.type ||
      target.description ||
      target.transactionDate ||
      target.latest,
  )
}

function sameText(left: string | null | undefined, right: string) {
  return (left ?? "").trim().toLowerCase() === right.trim().toLowerCase()
}

function sameAmount(left: string, right: string) {
  return Number(left) === Number(right)
}

function normalizeAmount(value: string | null | undefined): string | null {
  if (value == null) {
    return null
  }

  const trimmed = value.trim()

  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(trimmed)) {
    return null
  }

  const [whole = "", fraction = ""] = trimmed.split(".")

  if (!/[1-9]/.test(`${whole}${fraction}`)) {
    return null
  }

  return `${whole}.${fraction.padEnd(2, "0")}`
}

async function findCategory(name: string) {
  const needle = name.trim().toLowerCase()
  const categories = await categoryService.getCategories()

  return (
    categories.find(
      (category) => category.name.toLowerCase() === needle || category.slug === needle,
    ) ?? null
  )
}

async function savedLanguage(
  userId: string,
  explicit: ReplyLanguage | undefined,
): Promise<ReplyLanguage> {
  const preferences = await preferencesService.find(userId)

  return preferences?.language ?? explicit ?? "HINGLISH"
}

function updatedReply(language: ReplyLanguage, merchant: string, amount: string | null) {
  if (amount) {
    const formatted = formatInr(amount)

    if (language === "HINDI") {
      return `${merchant} transaction को ${formatted} कर दिया।`
    }

    if (language === "HINGLISH") {
      return `${merchant} transaction ko ${formatted} kar diya.`
    }

    return `Updated your ${merchant} transaction to ${formatted}.`
  }

  if (language === "HINDI") {
    return `${merchant} transaction अपडेट कर दिया।`
  }

  if (language === "HINGLISH") {
    return `${merchant} transaction update kar diya.`
  }

  return `Updated your ${merchant} transaction.`
}

function noneReply(language: ReplyLanguage, merchant?: string | null) {
  const name = merchant?.trim() || "matching"

  if (language === "HINDI") {
    return `${name} का कोई मेल खाता transaction नहीं मिला।`
  }

  if (language === "HINGLISH") {
    return `${name} ka koi matching transaction nahi mila.`
  }

  return `I couldn't find a matching ${name} transaction.`
}

const ORDINAL_CHOICES: Record<string, number> = {
  first: 0,
  second: 1,
  third: 2,
  fourth: 3,
  fifth: 4,
}

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
}

export async function applyPendingTransactionChoice(
  userId: string,
  chatId: string,
  text: string,
): Promise<string | null> {
  const pending = await pendingActionService.getActive(userId, chatId)

  if (!pending) {
    return null
  }

  const compact = text.trim().replace(/\s+/g, " ")

  if (/^(?:cancel(?:\s+that)?|never mind|nevermind)$/i.test(compact)) {
    await pendingActionService.clear(userId, chatId)
    return "Cancelled. I won't change that transaction."
  }

  const selection = parseSelection(compact)

  if (!selection) {
    return null
  }

  const language = await savedLanguage(userId, undefined)
  const payload = pending.payload
  const transactionId = payload.candidateIds[selection.index]

  if (!transactionId) {
    return `Please reply with a number from 1 to ${payload.candidateIds.length}.`
  }

  const candidateDate = payload.candidateDates[selection.index]

  if (selection.day != null && selection.month != null && candidateDate) {
    const stored = new Date(candidateDate)

    if (stored.getUTCDate() !== selection.day || stored.getUTCMonth() + 1 !== selection.month) {
      return "That transaction is not on the date you mentioned, so I didn't update it."
    }
  }

  await pendingActionService.clear(userId, chatId)

  if (payload.operation === "DELETE_TRANSACTION") {
    const deleted = await transactionService.deleteTransaction(userId, transactionId)

    if (!deleted) {
      return "That transaction is no longer available."
    }

    return `Deleted transaction ${selection.index + 1}.`
  }

  const changes = payload.changes
  const updated = await transactionService.updateTransaction(userId, transactionId, {
    ...(changes.amount ? { amount: changes.amount } : {}),
    ...(changes.merchant ? { merchant: changes.merchant } : {}),
    ...(changes.categoryId ? { categoryId: changes.categoryId } : {}),
    ...(changes.type ? { type: changes.type } : {}),
    ...(changes.description ? { description: changes.description } : {}),
    ...(changes.transactionDate ? { transactionDate: new Date(changes.transactionDate) } : {}),
  })

  if (!updated) {
    return "That transaction is no longer available."
  }

  return updatedReply(language, updated.merchant ?? "transaction", changes.amount ?? null)
}

async function rememberChoice(userId: string, chatId: string, payload: DisambiguationPayload) {
  await pendingActionService.save({ userId, chatId, payload })
}

async function clearChoice(userId: string, chatId: string) {
  await pendingActionService.clear(userId, chatId)
}

function parseSelection(text: string): { index: number; day?: number; month?: number } | null {
  const numbered = text.match(/^(\d+)\b/i)
  const ordinal = text.match(/^(?:the\s+)?(first|second|third|fourth|fifth)(?:\s+one)?\b/i)
  const index = numbered?.[1]
    ? Number(numbered[1]) - 1
    : ordinal?.[1]
      ? ORDINAL_CHOICES[ordinal[1].toLowerCase()]
      : null

  if (index == null || index < 0) {
    return null
  }

  const dated = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i)

  if (!dated?.[1] || !dated[2]) {
    return { index }
  }

  return {
    index,
    day: Number(dated[1]),
    month: MONTHS[dated[2].slice(0, 3).toLowerCase()],
  }
}

function numberList(count: number) {
  const numbers = Array.from({ length: count }, (_, index) => String(index + 1))

  if (numbers.length < 2) {
    return numbers[0] ?? ""
  }

  if (numbers.length === 2) {
    return `${numbers[0]} or ${numbers[1]}`
  }

  return `${numbers.slice(0, -1).join(", ")}, or ${numbers.at(-1)}`
}

function manyReply(
  language: ReplyLanguage,
  records: TransactionRecord[],
  merchant?: string | null,
) {
  const name = merchant?.trim() || records[0]?.merchant || "matching"
  const shown = records.slice(0, 5)
  const lines = shown.map((record, index) => {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    const when = `${record.transactionDate.getUTCDate()} ${months[record.transactionDate.getUTCMonth()]}`

    return `${index + 1}. ${formatInr(record.amount.toString())} ${record.merchant ?? "transaction"} — ${when}`
  })
  const numbers = numberList(shown.length)
  const lead =
    language === "HINDI"
      ? `कई ${name} transactions मिले। ${numbers} में से जवाब दें।`
      : language === "HINGLISH"
        ? `Kai ${name} transactions mile. ${numbers} mein se reply karein.`
        : `I found multiple ${name} transactions. Reply ${numbers}.`

  return [lead, ...lines].join("\n")
}

function invalidAmountReply(language: ReplyLanguage) {
  if (language === "HINDI") {
    return "यह amount मान्य नहीं है।"
  }

  if (language === "HINGLISH") {
    return "Yeh amount valid nahi hai."
  }

  return "That amount is not valid."
}

function missingCategoryReply(language: ReplyLanguage, name: string) {
  if (language === "HINDI") {
    return `${name} नाम की category नहीं मिली।`
  }

  if (language === "HINGLISH") {
    return `${name} naam ki category nahi mili.`
  }

  return `I couldn't find a category named ${name}.`
}

function formatInr(amount: string): string {
  const [whole = "", fraction = ""] = amount.split(".")
  const grouped =
    whole.length > 3
      ? `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${whole.slice(-3)}`
      : whole
  const trimmed = fraction.replace(/0+$/, "")

  return `₹${grouped}${trimmed ? `.${trimmed}` : ""}`
}
