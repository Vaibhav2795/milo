import { prisma } from "../db/prisma.js"

import { UserRepository } from "./users/user.repository.js"
import { UserService } from "./users/user.service.js"

import { TransactionRepository } from "./transactions/transaction.repository.js"
import { TransactionService } from "./transactions/transaction.service.js"

import { CategoryRepository } from "./categories/category.repository.js"
import { CategoryService } from "./categories/category.service.js"

import { FinancialService } from "./financial/financial.service.js"

import { BudgetRepository } from "./budgets/budget.repository.js"
import { BudgetService } from "./budgets/budget.service.js"

import { DashboardService } from "./dashboard/dashboard.service.js"

import { InsightsService } from "./insights/insights.service.js"

import { PreferencesRepository } from "./preferences/preferences.repository.js"
import { PreferencesService } from "./preferences/preferences.service.js"

import { RecurringTransactionRepository } from "./recurring-transactions/recurring-transaction.repository.js"
import { RecurringTransactionService } from "./recurring-transactions/recurring-transaction.service.js"

import { MerchantRuleRepository } from "./merchant-rules/merchant-rule.repository.js"
import { MerchantRuleService } from "./merchant-rules/merchant-rule.service.js"

import { PendingActionRepository } from "./pending-actions/pending-action.repository.js"
import { PendingActionService } from "./pending-actions/pending-action.service.js"

import { GoalContributionRepository } from "./goals/goal-contribution.repository.js"
import { GoalContributionService } from "./goals/goal-contribution.service.js"
import { GoalRepository } from "./goals/goal.repository.js"
import { GoalService } from "./goals/goal.service.js"

import { TelegramUpdateRepository } from "./telegram/telegram.update.repository.js"
import { ChatMessageRepository } from "./telegram/chat-message.repository.js"

const userRepository = new UserRepository(prisma)
const transactionRepository = new TransactionRepository(prisma)
const categoryRepository = new CategoryRepository(prisma)

export const telegramUpdateRepository = new TelegramUpdateRepository(prisma)

export const chatMessageRepository = new ChatMessageRepository(prisma)

export const userService = new UserService(userRepository)

export const transactionService = new TransactionService(transactionRepository)

export const categoryService = new CategoryService(categoryRepository)

export const financialService = new FinancialService(prisma)

const budgetRepository = new BudgetRepository(prisma)

export const budgetService = new BudgetService(
  budgetRepository,
  categoryService,
  transactionRepository,
)

export const dashboardService = new DashboardService(
  financialService,
  budgetService,
  transactionService,
)

export const insightsService = new InsightsService(
  financialService,
  budgetService,
)

const preferencesRepository = new PreferencesRepository(prisma)

export const preferencesService = new PreferencesService(
  preferencesRepository,
  userRepository,
)

export const recurringTransactionRepository = new RecurringTransactionRepository(
  prisma,
)

export const recurringTransactionService = new RecurringTransactionService(
  recurringTransactionRepository,
)

export const merchantRuleService = new MerchantRuleService(
  new MerchantRuleRepository(prisma),
)

export const pendingActionService = new PendingActionService(
  new PendingActionRepository(prisma),
)

const goalRepository = new GoalRepository(prisma)

export const goalContributionService = new GoalContributionService(
  new GoalContributionRepository(prisma),
  goalRepository,
)

export const goalService = new GoalService(goalRepository, goalContributionService)
