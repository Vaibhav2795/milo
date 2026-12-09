import { env } from "../../config/env.js"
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
import { AuthRepository } from "./auth/auth.repository.js"
import { AuthService } from "./auth/auth.service.js"
import { GoogleOAuthService, createGoogleIdTokenVerifier } from "./auth/google-oauth.service.js"
import { OAuthStateService } from "./auth/oauth-state.js"
import { SessionService } from "./auth/session.service.js"
import { ChannelIdentityRepository } from "./identity/channel-identity.repository.js"
import { ChannelLinkService } from "./identity/channel-link.service.js"
import { TelegramLinkService } from "./identity/telegram-link.service.js"
import { GoalRepository } from "./goals/goal.repository.js"
import { GoalService } from "./goals/goal.service.js"

import { TelegramUpdateRepository } from "./telegram/telegram.update.repository.js"
import { ChatMessageRepository } from "./telegram/chat-message.repository.js"
import { AllowanceService } from "./usage/allowance.service.js"
import { PlanService } from "./usage/plan.service.js"
import { UsageReportService } from "./usage/usage-report.js"

const userRepository = new UserRepository(prisma)
const channelIdentityRepository = new ChannelIdentityRepository(prisma)
const transactionRepository = new TransactionRepository(prisma)
const categoryRepository = new CategoryRepository(prisma)

export const telegramUpdateRepository = new TelegramUpdateRepository(prisma)

export const chatMessageRepository = new ChatMessageRepository(prisma)

export const userService = new UserService(userRepository, channelIdentityRepository)

export const channelLinkService = new ChannelLinkService(channelIdentityRepository)

export const telegramLinkService = new TelegramLinkService(prisma, env.TELEGRAM_LINK_TTL_MINUTES)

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

export const authService = new AuthService(new AuthRepository(prisma))

export const sessionService = new SessionService(prisma, env.AUTH_SESSION_TTL_DAYS)

export const oauthStateService = new OAuthStateService()

export const googleOAuthService =
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REDIRECT_URI
    ? new GoogleOAuthService(
        {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
          redirectUri: env.GOOGLE_REDIRECT_URI,
        },
        createGoogleIdTokenVerifier(env.GOOGLE_CLIENT_ID),
      )
    : null

/** The free plan's daily allowance of AI uses and photos. */
export const allowanceService = new AllowanceService(
  prisma,
  () => ({ ai: env.FREE_DAILY_AI_USES, photo: env.FREE_DAILY_PHOTOS }),
  async (userId) => (await preferencesService.find(userId))?.timezone || "Asia/Kolkata",
)

/** AI spend for the admin page. */
export const usageReportService = new UsageReportService(prisma, () => ({
  limits: { ai: env.FREE_DAILY_AI_USES, photo: env.FREE_DAILY_PHOTOS },
  usdToInr: env.USD_TO_INR,
}))

export const planService = new PlanService(prisma)
