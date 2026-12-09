import { Prisma } from "../../generated/prisma/client.js"

import type { CategoryService } from "../categories/category.service.js"
import type { TransactionRepository } from "../transactions/transaction.repository.js"
import { BudgetCategoryNotFoundError } from "./budget.errors.js"
import type { BudgetRepository } from "./budget.repository.js"
import type {
  BudgetView,
  CreateBudgetInput,
  UpdateBudgetInput,
} from "./budget.types.js"

type BudgetWithCategory = {
  id: string
  amount: Prisma.Decimal | string | number
  currency: string
  period: BudgetView["period"]
  startDate: Date
  endDate: Date
  categoryId: string
  userId: string
  category: {
    id: string
    name: string
  }
}

export class BudgetService {
  constructor(
    private readonly budgetRepository: BudgetRepository,
    private readonly categoryService: CategoryService,
    private readonly transactionRepository: TransactionRepository,
  ) {}

  async createBudget(input: CreateBudgetInput) {
    await this.requireCategory(input.userId, input.categoryId)

    const budget = await this.budgetRepository.create(input)

    return this.toView(budget, new Prisma.Decimal(0))
  }

  async getBudgets(userId: string) {
    const budgets = await this.budgetRepository.findManyByUser(userId)

    return Promise.all(budgets.map((budget) => this.withSpent(budget)))
  }

  async getBudgetById(userId: string, budgetId: string) {
    const budget = await this.budgetRepository.findById(userId, budgetId)

    if (!budget) {
      return null
    }

    return this.withSpent(budget)
  }

  async updateBudget(
    userId: string,
    budgetId: string,
    input: UpdateBudgetInput,
  ) {
    const existing = await this.budgetRepository.findById(userId, budgetId)

    if (!existing) {
      return null
    }

    if (input.categoryId) {
      await this.requireCategory(userId, input.categoryId)
    }

    const updated = await this.budgetRepository.update(userId, budgetId, input)

    if (!updated) {
      return null
    }

    return this.withSpent(updated)
  }

  async deleteBudget(userId: string, budgetId: string) {
    const existing = await this.budgetRepository.findById(userId, budgetId)

    if (!existing) {
      return false
    }

    return this.budgetRepository.delete(userId, budgetId)
  }

  /** Built-in, or the user's own: never someone else's category. */
  private async requireCategory(userId: string, categoryId: string) {
    const category = await this.categoryService.findForUser(userId, categoryId)

    if (!category) {
      throw new BudgetCategoryNotFoundError()
    }
  }

  private async withSpent(budget: BudgetWithCategory) {
    const spent = await this.transactionRepository.sumExpensesInRange({
      userId: budget.userId,
      categoryId: budget.categoryId,
      startDate: budget.startDate,
      endDate: budget.endDate,
    })

    return this.toView(budget, spent)
  }

  private toView(budget: BudgetWithCategory, spent: Prisma.Decimal): BudgetView {
    const amount = new Prisma.Decimal(budget.amount)
    const remaining = amount.sub(spent)
    const rawPercentage = amount.isZero()
      ? new Prisma.Decimal(0)
      : spent.div(amount).mul(100)
    const percentage = Prisma.Decimal.min(rawPercentage, new Prisma.Decimal(100))

    return {
      id: budget.id,
      category: {
        id: budget.category.id,
        name: budget.category.name,
      },
      amount: amount.toString(),
      currency: budget.currency,
      period: budget.period,
      spent: spent.toString(),
      remaining: remaining.toString(),
      percentage: percentage.toNumber(),
      isOverBudget: spent.gt(amount),
    }
  }
}
