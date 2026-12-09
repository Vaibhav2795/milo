import type { FastifyPluginAsync } from "fastify"

import { currentUser, requireAuth } from "../modules/auth/require-auth.js"
import {
  categoryService,
  recurringTransactionService,
  userService,
} from "../modules/index.js"
import {
  createRecurringTransactionSchema,
  recurringTransactionIdParamsSchema,
  recurringTransactionQuerySchema,
  updateRecurringTransactionSchema,
} from "../modules/recurring-transactions/recurring-transaction.schemas.js"

const recurringQuerySchema = recurringTransactionQuerySchema.omit({ userId: true })
import type { UpdateRecurringTransactionInput } from "../modules/recurring-transactions/recurring-transaction.types.js"
import {
  isRecurringScheduleMessage,
  RecurringScheduleError,
} from "../modules/recurring-transactions/recurring-transaction.validation.js"

type RecurringRecord = {
  id: string
  userId: string
  categoryId: string | null
  type: string
  amount: { toString(): string }
  currency: string
  merchant: string | null
  description: string | null
  frequency: string
  nextRunDate: Date | string
  startDate: Date | string
  endDate: Date | string | null
  isActive: boolean
  category: { id: string; name: string } | null
  createdAt: Date | string
  updatedAt: Date | string
}

export const recurringTransactionsRoute: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAuth)

  app.post("/api/recurring-transactions", async (request, reply) => {
    const query = recurringQuerySchema.safeParse(request.query)

    if (!query.success) {
      return validationError(reply, "Invalid query parameters", query.error.flatten())
    }

    const parsed = createRecurringTransactionSchema.safeParse(request.body)

    if (!parsed.success) {
      return schemaError(reply, parsed.error)
    }

    const user = await userService.getUserById(currentUser(request).id)

    if (!user) {
      return notFound(reply, "User not found")
    }

    if (parsed.data.categoryId) {
      const category = await categoryService.findForUser(user.id, parsed.data.categoryId)

      if (!category) {
        return notFound(reply, "Category not found")
      }
    }

    try {
    const created = await recurringTransactionService.createRecurringTransaction({
      userId: currentUser(request).id,
      categoryId: parsed.data.categoryId,
      type: parsed.data.type,
      amount: parsed.data.amount,
      currency: parsed.data.currency,
      merchant: parsed.data.merchant,
      description: parsed.data.description,
      frequency: parsed.data.frequency,
      nextRunDate: new Date(parsed.data.nextRunDate),
      startDate: new Date(parsed.data.startDate),
      endDate:
        parsed.data.endDate == null ? parsed.data.endDate : new Date(parsed.data.endDate),
      isActive: parsed.data.isActive,
    })

    return reply.status(201).send({
      data: toResponse(created),
    })
    } catch (error) {
      return sendRecurringError(error, reply)
    }
  })

  app.get("/api/recurring-transactions", async (request, reply) => {
    const query = recurringQuerySchema.safeParse(request.query)

    if (!query.success) {
      return validationError(reply, "Invalid query parameters", query.error.flatten())
    }

    const user = await userService.getUserById(currentUser(request).id)

    if (!user) {
      return notFound(reply, "User not found")
    }

    const records = await recurringTransactionService.getRecurringTransactions({
      userId: currentUser(request).id,
      isActive: query.data.isActive,
    })

    return reply.send({
      data: records.map(toResponse),
      meta: {
        total: records.length,
      },
    })
  })

  app.get("/api/recurring-transactions/:id", async (request, reply) => {
    const parsed = parseIdRequest(request)

    if (!parsed.ok) {
      return validationError(reply, "Invalid request parameters", parsed.details)
    }

    const user = await userService.getUserById(currentUser(request).id)

    if (!user) {
      return notFound(reply, "User not found")
    }

    const record = await recurringTransactionService.getRecurringTransactionById(
      currentUser(request).id,
      parsed.id,
    )

    if (!record) {
      return notFound(reply, "Recurring transaction not found")
    }

    return reply.send({
      data: toResponse(record),
    })
  })

  app.patch("/api/recurring-transactions/:id", async (request, reply) => {
    const parsed = parseIdRequest(request)

    if (!parsed.ok) {
      return validationError(reply, "Invalid request parameters", parsed.details)
    }

    const body = updateRecurringTransactionSchema.safeParse(request.body)

    if (!body.success) {
      return schemaError(reply, body.error)
    }

    const user = await userService.getUserById(currentUser(request).id)

    if (!user) {
      return notFound(reply, "User not found")
    }

    if (body.data.categoryId) {
      const category = await categoryService.findForUser(user.id, body.data.categoryId)

      if (!category) {
        return notFound(reply, "Category not found")
      }
    }

    try {
    const updated = await recurringTransactionService.updateRecurringTransaction(
      currentUser(request).id,
      parsed.id,
      toUpdateInput(body.data),
    )

    if (!updated) {
      return notFound(reply, "Recurring transaction not found")
    }

    return reply.send({
      data: toResponse(updated),
    })
    } catch (error) {
      return sendRecurringError(error, reply)
    }
  })

  app.delete("/api/recurring-transactions/:id", async (request, reply) => {
    const parsed = parseIdRequest(request)

    if (!parsed.ok) {
      return validationError(reply, "Invalid request parameters", parsed.details)
    }

    const user = await userService.getUserById(currentUser(request).id)

    if (!user) {
      return notFound(reply, "User not found")
    }

    const deleted = await recurringTransactionService.deleteRecurringTransaction(
      currentUser(request).id,
      parsed.id,
    )

    if (!deleted) {
      return notFound(reply, "Recurring transaction not found")
    }

    return reply.status(204).send()
  })
}

function parseIdRequest(request: { params: unknown; query: unknown }) {
  const params = recurringTransactionIdParamsSchema.safeParse(request.params)
  const query = recurringQuerySchema.safeParse(request.query)

  if (!params.success || !query.success) {
    return {
      ok: false as const,
      details: {
        ...(params.success ? {} : { params: params.error.flatten() }),
        ...(query.success ? {} : { query: query.error.flatten() }),
      },
    }
  }

  return {
    ok: true as const,
    id: params.data.id,
  }
}

function toUpdateInput(
  data: {
    categoryId?: string | null
    type?: UpdateRecurringTransactionInput["type"]
    amount?: number
    currency?: string
    merchant?: string | null
    description?: string | null
    frequency?: UpdateRecurringTransactionInput["frequency"]
    nextRunDate?: string
    startDate?: string
    endDate?: string | null
    isActive?: boolean
  },
): UpdateRecurringTransactionInput {
  return {
    ...(data.categoryId !== undefined && { categoryId: data.categoryId }),
    ...(data.type !== undefined && { type: data.type }),
    ...(data.amount !== undefined && { amount: data.amount }),
    ...(data.currency !== undefined && { currency: data.currency }),
    ...(data.merchant !== undefined && { merchant: data.merchant }),
    ...(data.description !== undefined && { description: data.description }),
    ...(data.frequency !== undefined && { frequency: data.frequency }),
    ...(data.nextRunDate !== undefined && { nextRunDate: new Date(data.nextRunDate) }),
    ...(data.startDate !== undefined && { startDate: new Date(data.startDate) }),
    ...(data.endDate !== undefined && {
      endDate: data.endDate === null ? null : new Date(data.endDate),
    }),
    ...(data.isActive !== undefined && { isActive: data.isActive }),
  }
}

function toResponse(record: RecurringRecord) {
  return {
    id: record.id,
    userId: record.userId,
    categoryId: record.categoryId,
    type: record.type,
    amount: record.amount.toString(),
    currency: record.currency,
    merchant: record.merchant,
    description: record.description,
    frequency: record.frequency,
    nextRunDate: toIso(record.nextRunDate),
    startDate: toIso(record.startDate),
    endDate: record.endDate ? toIso(record.endDate) : null,
    isActive: record.isActive,
    category: record.category
      ? {
          id: record.category.id,
          name: record.category.name,
        }
      : null,
    createdAt: toIso(record.createdAt),
    updatedAt: toIso(record.updatedAt),
  }
}

function toIso(value: Date | string) {
  return value instanceof Date ? value.toISOString() : value
}

function schemaError(
  reply: { status: (code: number) => { send: (body: unknown) => unknown } },
  error: { issues: { message: string }[]; flatten: () => unknown },
) {
  const scheduleMessage = error.issues.find((issue) =>
    isRecurringScheduleMessage(issue.message),
  )?.message

  if (scheduleMessage) {
    return reply.status(400).send({
      error: {
        code: "VALIDATION_ERROR",
        message: scheduleMessage,
      },
    })
  }

  return validationError(reply, "Invalid recurring transaction data", error.flatten())
}

function sendRecurringError(
  error: unknown,
  reply: { status: (code: number) => { send: (body: unknown) => unknown } },
) {
  if (error instanceof RecurringScheduleError) {
    return reply.status(400).send({
      error: {
        code: "VALIDATION_ERROR",
        message: error.message,
      },
    })
  }

  throw error
}

function validationError(
  reply: { status: (code: number) => { send: (body: unknown) => unknown } },
  message: string,
  details: unknown,
) {
  return reply.status(400).send({
    error: {
      code: "VALIDATION_ERROR",
      message,
      details,
    },
  })
}

function notFound(
  reply: { status: (code: number) => { send: (body: unknown) => unknown } },
  message: string,
) {
  return reply.status(404).send({
    error: {
      code: "NOT_FOUND",
      message,
    },
  })
}
