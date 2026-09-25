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

export type UpdateTransactionIntent = Extract<
  FinancialIntentResult,
  { intent: "UPDATE_TRANSACTION" }
>

export type DeleteTransactionIntent = Extract<
  FinancialIntentResult,
  { intent: "DELETE_TRANSACTION" }
>

export type CreateMerchantRuleIntent = Extract<
  FinancialIntentResult,
  { intent: "CREATE_MERCHANT_RULE" }
>

export type DeleteMerchantRuleIntent = Extract<
  FinancialIntentResult,
  { intent: "DELETE_MERCHANT_RULE" }
>

export type GetMerchantRulesIntent = Extract<
  FinancialIntentResult,
  { intent: "GET_MERCHANT_RULES" }
>

export type SummaryIntent = Extract<FinancialIntentResult, { intent: "GET_SUMMARY" }>

export type TransactionsIntent = Extract<
  FinancialIntentResult,
  { intent: "GET_TRANSACTIONS" }
>

export type UnknownIntent = Extract<FinancialIntentResult, { intent: "UNKNOWN" }>

export type CreateGoalIntent = Extract<FinancialIntentResult, { intent: "CREATE_GOAL" }>
export type GetGoalsIntent = Extract<FinancialIntentResult, { intent: "GET_GOALS" }>
export type GetGoalIntent = Extract<FinancialIntentResult, { intent: "GET_GOAL" }>
export type UpdateGoalIntent = Extract<FinancialIntentResult, { intent: "UPDATE_GOAL" }>
export type DeleteGoalIntent = Extract<FinancialIntentResult, { intent: "DELETE_GOAL" }>
export type CreateGoalContributionIntent = Extract<
  FinancialIntentResult,
  { intent: "CREATE_GOAL_CONTRIBUTION" }
>
export type GetGoalProgressIntent = Extract<FinancialIntentResult, { intent: "GET_GOAL_PROGRESS" }>
export type GetGoalContributionsIntent = Extract<
  FinancialIntentResult,
  { intent: "GET_GOAL_CONTRIBUTIONS" }
>
export type DeleteGoalContributionIntent = Extract<
  FinancialIntentResult,
  { intent: "DELETE_GOAL_CONTRIBUTION" }
>
