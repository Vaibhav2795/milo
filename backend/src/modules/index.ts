import { prisma } from "../db/prisma.js"

import { UserRepository } from "./users/user.repository.js"
import { UserService } from "./users/user.service.js"

import { TransactionRepository } from "./transactions/transaction.repository.js"
import { TransactionService } from "./transactions/transaction.service.js"

import { CategoryRepository } from "./categories/category.repository.js"
import { CategoryService } from "./categories/category.service.js"

import { FinancialService } from "./financial/financial.service.js"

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
