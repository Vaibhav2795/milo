import type { FinancialIntent } from "./ai.schemas.js"

export type FinancialIntentResult = FinancialIntent

export type CreateTransactionIntent = Extract<
  FinancialIntentResult,
  { intent: "CREATE_TRANSACTION" }
>

export type CreateTransactionsIntent = Extract<
  FinancialIntentResult,
  { intent: "CREATE_TRANSACTIONS" }
>

export type TransactionIntentType = CreateTransactionIntent["type"]

export type SummaryIntent = Extract<FinancialIntentResult, { intent: "GET_SUMMARY" }>

export type TransactionsIntent = Extract<
  FinancialIntentResult,
  { intent: "GET_TRANSACTIONS" }
>

export type UnknownIntent = Extract<FinancialIntentResult, { intent: "UNKNOWN" }>
