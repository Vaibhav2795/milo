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

export type GetBudgetIntent = Extract<FinancialIntentResult, { intent: "GET_BUDGET" }>

export type GetBudgetStatusIntent = Extract<
  FinancialIntentResult,
  { intent: "GET_BUDGET_STATUS" }
>

export type CreateBudgetIntent = Extract<
  FinancialIntentResult,
  { intent: "CREATE_BUDGET" }
>

export type UpdateBudgetIntent = Extract<
  FinancialIntentResult,
  { intent: "UPDATE_BUDGET" }
>

export type CreateRecurringTransactionIntent = Extract<
  FinancialIntentResult,
  { intent: "CREATE_RECURRING_TRANSACTION" }
>

export type GetRecurringTransactionsIntent = Extract<
  FinancialIntentResult,
  { intent: "GET_RECURRING_TRANSACTIONS" }
>

export type UpdateRecurringTransactionIntent = Extract<
  FinancialIntentResult,
  { intent: "UPDATE_RECURRING_TRANSACTION" }
>

export type DeleteRecurringTransactionIntent = Extract<
  FinancialIntentResult,
  { intent: "DELETE_RECURRING_TRANSACTION" }
>

export type SummaryIntent = Extract<FinancialIntentResult, { intent: "GET_SUMMARY" }>

export type TransactionsIntent = Extract<
  FinancialIntentResult,
  { intent: "GET_TRANSACTIONS" }
>

export type UnknownIntent = Extract<FinancialIntentResult, { intent: "UNKNOWN" }>
