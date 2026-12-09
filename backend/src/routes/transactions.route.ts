import type { FastifyPluginAsync } from "fastify"

import { requireAuth, currentUser } from "../modules/auth/require-auth.js"
import { categoryService, transactionService } from "../modules/index.js"
import {
  createTransactionSchema,
  transactionIdParamsSchema,
  transactionQuerySchema,
  updateTransactionSchema,
} from "../modules/transactions/transaction.schemas.js"

const transactionListQuerySchema = transactionQuerySchema.omit({ userId: true })

export const transactionsRoute: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAuth)

  app.get("/api/transactions", async (request, reply) => {
    const parsed = transactionListQuerySchema.safeParse(request.query)

    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: parsed.error.flatten(),
        },
      })
    }

    const { page, limit, type, categoryId, from, to } = parsed.data

    const result = await transactionService.getTransactions({
      userId: currentUser(request).id,
      page,
      limit,
      type,
      categoryId,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    })

    return reply.send({
      data: result.transactions,
      meta: {
        page,
        limit,
        total: result.total,
      },
    })
  })

  app.get("/api/transactions/:id", async (request, reply) => {
    const params = transactionIdParamsSchema.safeParse(request.params)

    if (!params.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid request parameters",
          details: params.error.flatten(),
        },
      })
    }

    const transaction = await transactionService.getTransactionById(
      currentUser(request).id,
      params.data.id,
    )

    if (!transaction) {
      return reply.status(404).send({
        error: {
          code: "NOT_FOUND",
          message: "Transaction not found",
        },
      })
    }

    return reply.send({
      data: transaction,
    })
  })

  app.post("/api/transactions", async (request, reply) => {
    const parsed = createTransactionSchema.safeParse(request.body)

    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid transaction data",
          details: parsed.error.flatten(),
        },
      })
    }

    if (parsed.data.categoryId && !(await categoryService.findForUser(currentUser(request).id, parsed.data.categoryId))) {
      return reply.status(400).send({ error: { code: "VALIDATION_ERROR", message: "Category not found" } })
    }

    const transaction = await transactionService.createTransaction({
      userId: currentUser(request).id,
      type: parsed.data.type,
      amount: parsed.data.amount,
      currency: parsed.data.currency,
      merchant: parsed.data.merchant,
      categoryId: parsed.data.categoryId,
      description: parsed.data.description,
      transactionDate: parsed.data.transactionDate
        ? new Date(parsed.data.transactionDate)
        : undefined,
      source: parsed.data.source,
      sourceMessageId: parsed.data.sourceMessageId,
      rawInput: parsed.data.rawInput,
    })

    return reply.status(201).send({
      data: transaction,
    })
  })

  app.patch("/api/transactions/:id", async (request, reply) => {
    const params = transactionIdParamsSchema.safeParse(request.params)

    if (!params.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid request parameters",
          details: params.error.flatten(),
        },
      })
    }

    const parsed = updateTransactionSchema.safeParse(request.body)

    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid transaction data",
          details: parsed.error.flatten(),
        },
      })
    }

    if (parsed.data.categoryId && !(await categoryService.findForUser(currentUser(request).id, parsed.data.categoryId))) {
      return reply.status(400).send({ error: { code: "VALIDATION_ERROR", message: "Category not found" } })
    }

    const transaction = await transactionService.updateTransaction(
      currentUser(request).id,
      params.data.id,
      {
        type: parsed.data.type,
        amount: parsed.data.amount,
        currency: parsed.data.currency,
        merchant: parsed.data.merchant,
        categoryId: parsed.data.categoryId,
        description: parsed.data.description,
        transactionDate: parsed.data.transactionDate
          ? new Date(parsed.data.transactionDate)
          : undefined,
      },
    )

    if (!transaction) {
      return reply.status(404).send({
        error: {
          code: "NOT_FOUND",
          message: "Transaction not found",
        },
      })
    }

    return reply.send({
      data: transaction,
    })
  })

  app.delete("/api/transactions/:id", async (request, reply) => {
    const params = transactionIdParamsSchema.safeParse(request.params)

    if (!params.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid request parameters",
          details: params.error.flatten(),
        },
      })
    }

    const deleted = await transactionService.deleteTransaction(
      currentUser(request).id,
      params.data.id,
    )

    if (!deleted) {
      return reply.status(404).send({
        error: {
          code: "NOT_FOUND",
          message: "Transaction not found",
        },
      })
    }

    return reply.status(204).send()
  })
}
