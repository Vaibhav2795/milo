import type { ParsedBankTransaction } from "./transaction-input.types.js"

export type BankSmsParser = {
  name: string
  parse(text: string): ParsedBankTransaction | null
}
