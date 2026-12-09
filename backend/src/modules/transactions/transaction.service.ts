import { TransactionRepository } from "./transaction.repository.js"
import { normalizeTransactionQuery } from "./transaction-query.validation.js"

import type { TransactionQueryInput } from "./transaction-query.types.js"
import type {
  CreateTransactionInput,
  GetTransactionsInput,
  UpdateTransactionInput,
} from "./transaction.types.js"

export class TransactionService {
  constructor(private readonly transactionRepository: TransactionRepository) {}

  async createTransaction(input: CreateTransactionInput) {
    return this.transactionRepository.create(input)
  }

  async getTransactions(input: GetTransactionsInput) {
    return this.transactionRepository.findMany(input)
  }

  async queryTransactions(input: TransactionQueryInput) {
    const query = normalizeTransactionQuery(input)
    const result = await this.transactionRepository.findManyByQuery(query)

    return {
      items: result.items,
      total: result.total,
      limit: query.limit,
      offset: query.offset,
      hasMore: query.offset + result.items.length < result.total,
    }
  }

  async findTelegramByReference(userId: string, reference: string) {
    return this.transactionRepository.findTelegramByReference(userId, reference)
  }

  async getTransactionsByIds(userId: string, transactionIds: string[]) {
    return this.transactionRepository.findByIds(userId, transactionIds)
  }

  async getTransactionById(userId: string, transactionId: string) {
    return this.transactionRepository.findById(userId, transactionId)
  }

  async updateTransaction(
    userId: string,
    transactionId: string,
    input: UpdateTransactionInput,
  ) {
    const existing = await this.transactionRepository.findById(
      userId,
      transactionId,
    )

    if (!existing) {
      return null
    }

    await this.transactionRepository.update(userId, transactionId, input)

    return this.transactionRepository.findById(userId, transactionId)
  }

  async deleteTransaction(userId: string, transactionId: string) {
    const existing = await this.transactionRepository.findById(
      userId,
      transactionId,
    )

    if (!existing) {
      return false
    }

    await this.transactionRepository.delete(userId, transactionId)

    return true
  }
}
