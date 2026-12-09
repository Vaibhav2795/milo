/**
 * Does the box hold bank or UPI SMS, pasted as they came? Then Milo saves them
 * on Send without the AI, and the composer says so. A loose check: the server
 * decides (common-sms.parser.ts and the bank parsers). Typed sentences like
 * "sent 5000 to mom" have no bank word, so they aren't counted.
 */

const AMOUNT = /(?:rs\.?|inr|₹)\s*\d|\b(?:debited|credited)\s+(?:by|for|with)\s+(?:rs\.?|inr|₹)?\s*\d/i
const BANK_WORDS = /\b(?:a\/c|acct|account|upi|utr|ref(?:no)?|imps|neft|rtgs|debited|credited|avl\.? bal|vpa)\b/i
const MONEY_WORDS = /\b(?:sent|paid|debited|credited|received|spent|withdrawn|deposited|transferred)\b/i

function isSms(text: string): boolean {
  return AMOUNT.test(text) && BANK_WORDS.test(text) && MONEY_WORDS.test(text)
}

/** How many SMS the text holds: 0 when it doesn't look like bank SMS at all. */
export function countBankSms(text: string): number {
  const trimmed = text.trim()
  if (trimmed.length < 25 || (trimmed.endsWith("?") && !/not you\?$/i.test(trimmed))) return 0
  // Several are pasted with blank lines between them, or one per line.
  const blocks = trimmed.split(/\n\s*\n/)
  const pieces = blocks.length > 1 ? blocks : trimmed.split("\n")
  const found = pieces.filter((piece) => isSms(piece)).length
  if (found > 1) return found
  return isSms(trimmed) ? 1 : 0
}
