import {
  direction,
  extractAccountLast4,
  extractAmount,
  extractDate,
  extractPayee,
  extractReference,
} from "./bank-sms.fields.js"
import type { BankSmsParser } from "./bank-sms.types.js"
import type { ParsedBankTransaction } from "./transaction-input.types.js"

export const sbiBankSmsParser: BankSmsParser = {
  name: "sbi-bank",
  parse(text: string): ParsedBankTransaction | null {
    const compact = text.replace(/\s+/g, " ").trim()

    if (!/\b(?:dear upi user|a\/c)\b/i.test(compact)) {
      return null
    }

    const type = direction(compact)
    const amount = extractAmount(compact)

    if (!type || !amount) {
      return null
    }

    return {
      type,
      amount,
      currency: "INR",
      merchant: extractPayee(compact),
      transactionDate: extractDate(compact),
      reference: extractReference(compact),
      accountLast4: extractAccountLast4(compact),
      rawInput: text,
    }
  },
}
