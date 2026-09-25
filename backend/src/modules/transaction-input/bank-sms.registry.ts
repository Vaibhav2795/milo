import { axisBankSmsParser } from "./axis-bank.parser.js"
import { hdfcBankSmsParser } from "./bank-sms.parser.js"
import type { BankSmsParser } from "./bank-sms.types.js"
import { genericUpiParser } from "./generic-upi.parser.js"
import { iciciBankSmsParser } from "./icici-bank.parser.js"
import { sbiBankSmsParser } from "./sbi-bank.parser.js"
import type { ParsedBankTransaction } from "./transaction-input.types.js"

export const bankSmsParsers: BankSmsParser[] = [
  hdfcBankSmsParser,
  iciciBankSmsParser,
  sbiBankSmsParser,
  axisBankSmsParser,
  genericUpiParser,
]

export function parseBankSms(text: string): ParsedBankTransaction | null {
  for (const parser of bankSmsParsers) {
    const parsed = parser.parse(text)

    if (parsed) {
      return parsed
    }
  }

  return null
}
