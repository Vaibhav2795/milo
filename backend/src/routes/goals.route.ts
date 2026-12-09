import type { FastifyPluginAsync } from "fastify"

import {
  createGoalSchema,
  goalIdParamsSchema,
  goalUserIdQuerySchema,
  parseGoalDate,
  updateGoalSchema,
} from "../modules/goals/goal.schemas.js"
import {
  createContributionSchema,
  goalContributionParamsSchema,
} from "../modules/goals/goal-contribution.schemas.js"
import { GoalContributionValidationError } from "../modules/goals/goal-contribution.validation.js"
import { GoalValidationError } from "../modules/goals/goal.validation.js"
import { currentUser, requireAuth } from "../modules/auth/require-auth.js"
import { goalContributionService, goalService } from "../modules/index.js"

const goalQuerySchema = goalUserIdQuerySchema.omit({ userId: true })

export const goalsRoute: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAuth)

  app.get("/api/goals", async (request, reply) => {
    const query = goalQuerySchema.safeParse(request.query)

    if (!query.success) {
      return validationError(reply, query.error.flatten())
    }

    const goals = await goalService.getGoalsWithProgress({
      userId: currentUser(request).id,
      status: query.data.status,
    })

    return reply.send({ data: goals })
  })

  app.get("/api/goals/summary", async (request, reply) => {
    const query = goalQuerySchema.omit({ status: true }).safeParse(request.query)

    if (!query.success) {
      return validationError(reply, query.error.flatten())
    }

    const summary = await goalService.getGoalsSummary(currentUser(request).id)

    return reply.send({ data: summary })
  })

  app.get("/api/goals/:id", async (request, reply) => {
    const params = goalIdParamsSchema.safeParse(request.params)
    const query = goalQuerySchema.safeParse(request.query)

    if (!params.success || !query.success) {
      return validationError(reply, {
        ...(params.success ? {} : { params: params.error.flatten() }),
        ...(query.success ? {} : { query: query.error.flatten() }),
      })
    }

    const goal = await goalService.getGoalWithProgress(currentUser(request).id, params.data.id)

    if (!goal) {
      return notFound(reply)
    }

    return reply.send({ data: goal })
  })

  app.post("/api/goals", async (request, reply) => {
    const query = goalQuerySchema.safeParse(request.query)

    if (!query.success) {
      return validationError(reply, query.error.flatten())
    }

    const parsed = createGoalSchema.safeParse(request.body)

    if (!parsed.success) {
      return validationError(reply, parsed.error.flatten())
    }

    try {
      const goal = await goalService.createGoal({
        userId: currentUser(request).id,
        name: parsed.data.name,
        targetAmount: parsed.data.targetAmount,
        currency: parsed.data.currency,
        targetDate: parsed.data.targetDate ? parseGoalDate(parsed.data.targetDate) : null,
        status: parsed.data.status,
      })

      return reply.status(201).send({ data: goal })
    } catch (error) {
      return sendGoalError(error, reply)
    }
  })

  app.patch("/api/goals/:id", async (request, reply) => {
    const params = goalIdParamsSchema.safeParse(request.params)
    const query = goalQuerySchema.omit({ status: true }).safeParse(request.query)

    if (!params.success || !query.success) {
      return validationError(reply, {
        ...(params.success ? {} : { params: params.error.flatten() }),
        ...(query.success ? {} : { query: query.error.flatten() }),
      })
    }

    const parsed = updateGoalSchema.safeParse(request.body)

    if (!parsed.success) {
      return validationError(reply, parsed.error.flatten())
    }

    try {
      const goal = await goalService.updateGoal(currentUser(request).id, params.data.id, {
        name: parsed.data.name,
        targetAmount: parsed.data.targetAmount,
        currency: parsed.data.currency,
        targetDate:
          parsed.data.targetDate === undefined
            ? undefined
            : parsed.data.targetDate
              ? parseGoalDate(parsed.data.targetDate)
              : null,
        status: parsed.data.status,
      })

      if (!goal) {
        return notFound(reply)
      }

      return reply.send({ data: goal })
    } catch (error) {
      return sendGoalError(error, reply)
    }
  })

  app.delete("/api/goals/:id", async (request, reply) => {
    const params = goalIdParamsSchema.safeParse(request.params)
    const query = goalQuerySchema.omit({ status: true }).safeParse(request.query)

    if (!params.success || !query.success) {
      return validationError(reply, {
        ...(params.success ? {} : { params: params.error.flatten() }),
        ...(query.success ? {} : { query: query.error.flatten() }),
      })
    }

    const deleted = await goalService.deleteGoal(currentUser(request).id, params.data.id)

    if (!deleted) {
      return notFound(reply)
    }

    return reply.status(204).send()
  })

  app.get("/api/goals/:goalId/contributions", async (request, reply) => {
    const params = goalContributionParamsSchema.safeParse(request.params)
    const query = goalQuerySchema.omit({ status: true }).safeParse(request.query)

    if (!params.success || !query.success) {
      return validationError(reply, {
        ...(params.success ? {} : { params: params.error.flatten() }),
        ...(query.success ? {} : { query: query.error.flatten() }),
      })
    }

    const contributions = await goalContributionService.listContributions(
      currentUser(request).id,
      params.data.goalId,
    )

    if (!contributions) {
      return notFound(reply)
    }

    return reply.send({ data: contributions })
  })

  app.get("/api/goals/:goalId/progress", async (request, reply) => {
    const params = goalContributionParamsSchema.safeParse(request.params)
    const query = goalQuerySchema.omit({ status: true }).safeParse(request.query)

    if (!params.success || !query.success) {
      return validationError(reply, {
        ...(params.success ? {} : { params: params.error.flatten() }),
        ...(query.success ? {} : { query: query.error.flatten() }),
      })
    }

    const progress = await goalContributionService.getGoalProgress(
      currentUser(request).id,
      params.data.goalId,
    )

    if (!progress) {
      return notFound(reply)
    }

    return reply.send({ data: progress })
  })

  app.get("/api/goals/:goalId/contributions/:contributionId", async (request, reply) => {
    const params = goalContributionParamsSchema
      .required({ contributionId: true })
      .safeParse(request.params)
    const query = goalQuerySchema.omit({ status: true }).safeParse(request.query)

    if (!params.success || !query.success) {
      return validationError(reply, {
        ...(params.success ? {} : { params: params.error.flatten() }),
        ...(query.success ? {} : { query: query.error.flatten() }),
      })
    }

    const contribution = await goalContributionService.getContribution(
      currentUser(request).id,
      params.data.goalId,
      params.data.contributionId,
    )

    if (!contribution) {
      return notFound(reply)
    }

    return reply.send({ data: contribution })
  })

  app.post("/api/goals/:goalId/contributions", async (request, reply) => {
    const params = goalContributionParamsSchema.safeParse(request.params)
    const query = goalQuerySchema.omit({ status: true }).safeParse(request.query)

    if (!params.success || !query.success) {
      return validationError(reply, {
        ...(params.success ? {} : { params: params.error.flatten() }),
        ...(query.success ? {} : { query: query.error.flatten() }),
      })
    }

    const parsed = createContributionSchema.safeParse(request.body)

    if (!parsed.success) {
      return validationError(reply, parsed.error.flatten())
    }

    try {
      const contribution = await goalContributionService.createContribution({
        userId: currentUser(request).id,
        goalId: params.data.goalId,
        amount: parsed.data.amount,
        currency: parsed.data.currency,
        contributionDate: parsed.data.contributionDate
          ? parseGoalDate(parsed.data.contributionDate)
          : undefined,
        note: parsed.data.note,
        transactionId: parsed.data.transactionId,
      })

      if (!contribution) {
        return notFound(reply)
      }

      return reply.status(201).send({ data: contribution })
    } catch (error) {
      return sendGoalError(error, reply)
    }
  })

  app.delete(
    "/api/goals/:goalId/contributions/:contributionId",
    async (request, reply) => {
      const params = goalContributionParamsSchema
        .required({ contributionId: true })
        .safeParse(request.params)
      const query = goalQuerySchema.omit({ status: true }).safeParse(request.query)

      if (!params.success || !query.success) {
        return validationError(reply, {
          ...(params.success ? {} : { params: params.error.flatten() }),
          ...(query.success ? {} : { query: query.error.flatten() }),
        })
      }

      const deleted = await goalContributionService.deleteContribution(
        currentUser(request).id,
        params.data.goalId,
        params.data.contributionId,
      )

      if (!deleted) {
        return notFound(reply)
      }

      return reply.status(204).send()
    },
  )
}

function validationError(
  reply: { status: (code: number) => { send: (body: unknown) => unknown } },
  details: unknown,
) {
  return reply.status(400).send({
    error: {
      code: "VALIDATION_ERROR",
      message: "Invalid goal request",
      details,
    },
  })
}

function notFound(reply: { status: (code: number) => { send: (body: unknown) => unknown } }) {
  return reply.status(404).send({
    error: {
      code: "NOT_FOUND",
      message: "Goal not found",
    },
  })
}

function sendGoalError(
  error: unknown,
  reply: { status: (code: number) => { send: (body: unknown) => unknown } },
) {
  if (error instanceof GoalValidationError || error instanceof GoalContributionValidationError) {
    return reply.status(400).send({
      error: {
        code: "VALIDATION_ERROR",
        message: error.message,
      },
    })
  }

  throw error
}
