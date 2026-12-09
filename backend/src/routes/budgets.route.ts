import type { FastifyPluginAsync } from "fastify"

import { currentUser, requireAuth } from "../modules/auth/require-auth.js"
import { budgetService } from "../modules/index.js"
import {
  BudgetCategoryNotFoundError,
  BudgetConflictError,
} from "../modules/budgets/budget.errors.js"
import {
  budgetIdParamsSchema,
  budgetUserIdQuerySchema,
  createBudgetSchema,
  updateBudgetSchema,
} from "../modules/budgets/budget.schemas.js"

const ownerQuerySchema = budgetUserIdQuerySchema.omit({ userId: true })

export const budgetsRoute: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAuth)

  app.get("/api/budgets", async (request, reply) => {
    const query = ownerQuerySchema.safeParse(request.query)

    if (!query.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: query.error.flatten(),
        },
      })
    }

    const budgets = await budgetService.getBudgets(currentUser(request).id)

    return reply.send({
      data: budgets,
    })
  })

  app.get("/api/budgets/:id", async (request, reply) => {
    const params = budgetIdParamsSchema.safeParse(request.params)
    const query = ownerQuerySchema.safeParse(request.query)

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

    const budget = await budgetService.getBudgetById(
      currentUser(request).id,
      params.data.id,
    )

    if (!budget) {
      return reply.status(404).send({
        error: {
          code: "NOT_FOUND",
          message: "Budget not found",
        },
      })
    }

    return reply.send({
      data: budget,
    })
  })

  app.post("/api/budgets", async (request, reply) => {
    const query = ownerQuerySchema.safeParse(request.query)

    if (!query.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: query.error.flatten(),
        },
      })
    }

    const parsed = createBudgetSchema.safeParse(request.body)

    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid budget data",
          details: parsed.error.flatten(),
        },
      })
    }

    try {
      const budget = await budgetService.createBudget({
        userId: currentUser(request).id,
        categoryId: parsed.data.categoryId,
        amount: parsed.data.amount,
        currency: parsed.data.currency,
        period: parsed.data.period,
        startDate: new Date(parsed.data.startDate),
        endDate: new Date(parsed.data.endDate),
      })

      return reply.status(201).send({
        data: budget,
      })
    } catch (error) {
      return sendBudgetError(error, reply)
    }
  })

  app.patch("/api/budgets/:id", async (request, reply) => {
    const params = budgetIdParamsSchema.safeParse(request.params)
    const query = ownerQuerySchema.safeParse(request.query)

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

    const parsed = updateBudgetSchema.safeParse(request.body)

    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid budget data",
          details: parsed.error.flatten(),
        },
      })
    }

    try {
      const budget = await budgetService.updateBudget(
        currentUser(request).id,
        params.data.id,
        {
          categoryId: parsed.data.categoryId,
          amount: parsed.data.amount,
          currency: parsed.data.currency,
          period: parsed.data.period,
          startDate: parsed.data.startDate
            ? new Date(parsed.data.startDate)
            : undefined,
          endDate: parsed.data.endDate
            ? new Date(parsed.data.endDate)
            : undefined,
        },
      )

      if (!budget) {
        return reply.status(404).send({
          error: {
            code: "NOT_FOUND",
            message: "Budget not found",
          },
        })
      }

      return reply.send({
        data: budget,
      })
    } catch (error) {
      return sendBudgetError(error, reply)
    }
  })

  app.delete("/api/budgets/:id", async (request, reply) => {
    const params = budgetIdParamsSchema.safeParse(request.params)
    const query = ownerQuerySchema.safeParse(request.query)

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

    const deleted = await budgetService.deleteBudget(
      currentUser(request).id,
      params.data.id,
    )

    if (!deleted) {
      return reply.status(404).send({
        error: {
          code: "NOT_FOUND",
          message: "Budget not found",
        },
      })
    }

    return reply.status(204).send()
  })
}

function sendBudgetError(
  error: unknown,
  reply: { status: (code: number) => { send: (body: unknown) => unknown } },
) {
  if (error instanceof BudgetConflictError) {
    return reply.status(409).send({
      error: {
        code: "CONFLICT",
        message: error.message,
      },
    })
  }

  if (error instanceof BudgetCategoryNotFoundError) {
    return reply.status(404).send({
      error: {
        code: "NOT_FOUND",
        message: error.message,
      },
    })
  }

  throw error
}
