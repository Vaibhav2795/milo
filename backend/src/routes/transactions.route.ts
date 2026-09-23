import type { FastifyPluginAsync } from "fastify"

import { transactionService } from "../modules/index.js"
import {
  createTransactionSchema,
  transactionIdParamsSchema,
  transactionQuerySchema,
  transactionUserIdQuerySchema,
  updateTransactionSchema,
} from "../modules/transactions/transaction.schemas.js"

export const transactionsRoute: FastifyPluginAsync = async (app) => {
  app.get("/api/transactions", async (request, reply) => {
    const parsed = transactionQuerySchema.safeParse(request.query)

    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: parsed.error.flatten(),
        },
      })
    }

    const { userId, page, limit, type, categoryId, from, to } = parsed.data

    const result = await transactionService.getTransactions({
      userId,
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
    const query = transactionUserIdQuerySchema.safeParse(request.query)

    if (!params.success || !query.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid request parameters",
          details: {
            ...(params.success ? {} : { params: params.error.flatten() }),
            ...(query.success ? {} : { query: query.error.flatten() }),
          },
        },
      })
    }

    const transaction = await transactionService.getTransactionById(
      query.data.userId,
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
    const query = transactionUserIdQuerySchema.safeParse(request.query)

    if (!query.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: query.error.flatten(),
        },
      })
    }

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

    const transaction = await transactionService.createTransaction({
      userId: query.data.userId,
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
    const query = transactionUserIdQuerySchema.safeParse(request.query)

    if (!params.success || !query.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid request parameters",
          details: {
            ...(params.success ? {} : { params: params.error.flatten() }),
            ...(query.success ? {} : { query: query.error.flatten() }),
          },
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

    const transaction = await transactionService.updateTransaction(
      query.data.userId,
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
    const query = transactionUserIdQuerySchema.safeParse(request.query)

    if (!params.success || !query.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid request parameters",
          details: {
            ...(params.success ? {} : { params: params.error.flatten() }),
            ...(query.success ? {} : { query: query.error.flatten() }),
          },
        },
      })
    }

    const deleted = await transactionService.deleteTransaction(
      query.data.userId,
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
