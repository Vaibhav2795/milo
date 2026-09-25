export type ParsedBankTransaction = {
  type: "EXPENSE" | "INCOME" | "TRANSFER"
  amount: string
  currency: "INR"
  merchant: string | null
  transactionDate: Date | null
  reference: string | null
  accountLast4: string | null
  rawInput: string
}
