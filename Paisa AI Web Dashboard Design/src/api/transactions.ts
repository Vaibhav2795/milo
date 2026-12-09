import { apiGet, apiSend } from "../lib/apiClient"
import type {
  CreateTransactionBody,
  TransactionListQuery,
  TransactionListResponse,
  TransactionResponse,
  UpdateTransactionBody,
} from "../types/transaction"

function queryString(extra?: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams()
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      if (value !== undefined && value !== "") params.set(key, String(value))
    }
  }
  const search = params.toString()
  return search ? `?${search}` : ""
}

export function listTransactions(
  query: TransactionListQuery,
  signal?: AbortSignal,
): Promise<TransactionListResponse> {
  const search = queryString({
    page: query.page,
    limit: query.limit,
    type: query.type,
    categoryId: query.categoryId,
    from: query.from,
    to: query.to,
  })
  return apiGet<TransactionListResponse>(`/api/transactions${search}`, signal)
}

export function getTransaction(id: string, signal?: AbortSignal): Promise<TransactionResponse> {
  return apiGet<TransactionResponse>(`/api/transactions/${id}`, signal)
}

export function createTransaction(body: CreateTransactionBody): Promise<TransactionResponse> {
  return apiSend<TransactionResponse>("/api/transactions", "POST", body) as Promise<TransactionResponse>
}

export function updateTransaction(id: string, body: UpdateTransactionBody): Promise<TransactionResponse> {
  return apiSend<TransactionResponse>(`/api/transactions/${id}`, "PATCH", body) as Promise<TransactionResponse>
}

export function deleteTransaction(id: string): Promise<null> {
  return apiSend<null>(`/api/transactions/${id}`, "DELETE")
}
