import { inferCategorySlug } from "../categories/category.inference.js"
import {
  categoryService,
  merchantRuleService,
  preferencesService,
  transactionService,
} from "../index.js"
import type { TelegramMessage } from "../telegram/telegram.types.js"
import { toInbound, type InboundMessage } from "../chat/inbound-message.js"
import { parseBankSms } from "./bank-sms.registry.js"
import { normalizeParsedBankTransaction } from "./bank-sms.transaction.js"
import { normalizeMerchant } from "./merchant-normalizer.js"
import type { ParsedBankTransaction } from "./transaction-input.types.js"

type ReplyLanguage = "ENGLISH" | "HINDI" | "HINGLISH"

export async function recordBankSmsTransaction(input: {
  userId: string
  message: TelegramMessage | InboundMessage
  parsed: ParsedBankTransaction
}): Promise<string> {
  const message = toInbound(input.message)
  const language = await savedLanguage(input.userId)
  const normalized = normalizeParsedBankTransaction(input.parsed)

  if (!normalized) {
    return recordFailedReply(language)
  }

  const normalizedMerchant = normalizeMerchant(normalized.merchant)
  const ruled = await merchantRuleService.apply(input.userId, normalizedMerchant, normalized.merchant)
  const merchant = ruled.merchant

  if (!merchant) {
    return missingCategoryReply(language, "this payment")
  }

  const category = ruled.categoryId
    ? await categoryService.getCategoryById(ruled.categoryId)
    : await categoryService.getCategoryBySlug(inferCategorySlug(merchant))

  if (!category) {
    return missingCategoryReply(language, merchant)
  }

  if (normalized.reference) {
    const candidates = await transactionService.findTelegramByReference(
      input.userId,
      normalized.reference,
    )
    const duplicate = candidates.find((transaction) => {
      if (!transaction.rawInput) {
        return false
      }

      return parseBankSms(transaction.rawInput)?.reference === normalized.reference
    })

    if (duplicate) {
      return alreadyRecordedReply(language)
    }
  }

  try {
    const created = await transactionService.createTransaction({
      userId: input.userId,
      type: normalized.type,
      amount: normalized.amount,
      currency: normalized.currency,
      merchant,
      categoryId: category.id,
      source: message.channel,
      sourceMessageId: message.messageId,
      rawInput: normalized.rawInput,
      transactionDate: normalized.transactionDate ?? undefined,
    })

    return confirmationReply(
      language,
      created.amount.toString(),
      merchant,
      category.name,
      normalized.transactionDate,
    )
  } catch {
    return recordFailedReply(language)
  }
}

async function savedLanguage(userId: string): Promise<ReplyLanguage> {
  const preferences = await preferencesService.find(userId)

  return preferences?.language ?? "HINGLISH"
}

function confirmationReply(
  language: ReplyLanguage,
  amount: string,
  merchant: string,
  categoryName: string,
  transactionDate: Date | null,
) {
  const formatted = formatInr(amount)
  const emoji = categoryEmoji(categoryName)
  const date = transactionDate ? formatDate(language, transactionDate) : null

  if (language === "HINDI") {
    return [
      `${formatted} ${merchant} में जोड़ दिया ${emoji}`,
      `श्रेणी: ${categoryName}`,
      ...(date ? [`तारीख: ${date}`] : []),
    ].join("\n")
  }

  if (language === "ENGLISH") {
    return [
      `${formatted} added for ${merchant} ${emoji}`,
      `Category: ${categoryName}`,
      ...(date ? [`Date: ${date}`] : []),
    ].join("\n")
  }

  return [
    `${formatted} ${merchant} mein add kar diya ${emoji}`,
    `Category: ${categoryName}`,
    ...(date ? [`Date: ${date}`] : []),
  ].join("\n")
}

function alreadyRecordedReply(language: ReplyLanguage) {
  if (language === "HINDI") {
    return "यह लेन-देन पहले से दर्ज है।"
  }

  if (language === "ENGLISH") {
    return "This transaction was already recorded."
  }

  return "Yeh transaction pehle se record ho chuka hai."
}

function missingCategoryReply(language: ReplyLanguage, merchant: string) {
  if (language === "HINDI") {
    return `${merchant} की श्रेणी नहीं मिली, इसलिए लेन-देन दर्ज नहीं किया।`
  }

  if (language === "ENGLISH") {
    return `I couldn't match a category for ${merchant}, so I didn't record this transaction.`
  }

  return `${merchant} ki category nahi mili, isliye transaction record nahi kiya.`
}

function recordFailedReply(language: ReplyLanguage) {
  if (language === "HINDI") {
    return "लेन-देन दर्ज नहीं हो पाया। दोबारा कोशिश करें।"
  }

  if (language === "ENGLISH") {
    return "I couldn't record this transaction. Please try again."
  }

  return "Transaction record nahi ho paya. Dobara try karein."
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

function formatDate(language: ReplyLanguage, value: Date) {
  const day = value.getUTCDate()
  const month = value.getUTCMonth()

  if (language === "HINDI") {
    const months = [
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

    return `${day} ${months[month]}`
  }

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

  return `${day} ${months[month]}`
}

function categoryEmoji(categoryName: string): string {
  switch (categoryName) {
    case "Food":
      return "🍔"
    case "Groceries":
    case "Groceries & Household":
      return "🛒"
    case "Transport":
      return "🚕"
    case "Bills":
      return "💡"
    case "Entertainment":
      return "🎬"
    default:
      return "💸"
  }
}
