import { RecurringTransactionRepository } from "./recurring-transaction.repository.js"
import {
  RecurringScheduleError,
  recurringScheduleError,
} from "./recurring-transaction.validation.js"

import type {
  CreateRecurringTransactionInput,
  GetRecurringTransactionsInput,
  UpdateRecurringTransactionInput,
} from "./recurring-transaction.types.js"

export class RecurringTransactionService {
  constructor(
    private readonly recurringTransactionRepository: RecurringTransactionRepository,
  ) {}

  async createRecurringTransaction(input: CreateRecurringTransactionInput) {
    this.assertSchedule(input)

    return this.recurringTransactionRepository.create(input)
  }

  async getRecurringTransactions(input: GetRecurringTransactionsInput) {
    return this.recurringTransactionRepository.findMany(input)
  }

  async getRecurringTransactionById(
    userId: string,
    recurringTransactionId: string,
  ) {
    return this.recurringTransactionRepository.findById(
      userId,
      recurringTransactionId,
    )
  }

  async updateRecurringTransaction(
    userId: string,
    recurringTransactionId: string,
    input: UpdateRecurringTransactionInput,
  ) {
    const existing = await this.recurringTransactionRepository.findById(
      userId,
      recurringTransactionId,
    )

    if (!existing) {
      return null
    }

    this.assertSchedule({
      startDate: input.startDate ?? existing.startDate,
      nextRunDate: input.nextRunDate ?? existing.nextRunDate,
      endDate: input.endDate !== undefined ? input.endDate : existing.endDate,
    })

    await this.recurringTransactionRepository.update(
      userId,
      recurringTransactionId,
      input,
    )

    return this.recurringTransactionRepository.findById(
      userId,
      recurringTransactionId,
    )
  }

  async deleteRecurringTransaction(
    userId: string,
    recurringTransactionId: string,
  ) {
    const existing = await this.recurringTransactionRepository.findById(
      userId,
      recurringTransactionId,
    )

    if (!existing) {
      return false
    }

    await this.recurringTransactionRepository.delete(
      userId,
      recurringTransactionId,
    )

    return true
  }

  private assertSchedule(input: {
    startDate: Date
    nextRunDate: Date
    endDate?: Date | null
  }) {
    const message = recurringScheduleError(input)

    if (message) {
      throw new RecurringScheduleError(message)
    }
  }
}
