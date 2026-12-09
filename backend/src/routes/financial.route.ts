import type { FastifyPluginAsync } from "fastify"

import { currentUser, requireAuth } from "../modules/auth/require-auth.js"
import { financialService, insightsService } from "../modules/index.js"
import { financialQuerySchema } from "../modules/financial/financial.schemas.js"

const financialPeriodQuerySchema = financialQuerySchema.omit({ userId: true })

function resolvePeriod(input: { year?: number; month?: number }) {
  const now = new Date()

  return {
    year: input.year ?? now.getUTCFullYear(),
    month: input.month ?? now.getUTCMonth() + 1,
  }
}

export const financialRoute: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAuth)

  app.get("/api/financial/summary", async (request, reply) => {
    const parsed = financialPeriodQuerySchema.safeParse(request.query)

    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: parsed.error.flatten(),
        },
      })
    }

    const { year, month } = resolvePeriod(parsed.data)

    const summary = await financialService.getMonthlySummary(
      currentUser(request).id,
      year,
      month,
    )

    return reply.send({
      data: summary,
    })
  })

  app.get("/api/financial/categories", async (request, reply) => {
    const parsed = financialPeriodQuerySchema.safeParse(request.query)

    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: parsed.error.flatten(),
        },
      })
    }

    const { year, month } = resolvePeriod(parsed.data)

    const categories = await financialService.getCategorySummary(
      currentUser(request).id,
      year,
      month,
    )

    return reply.send({
      data: categories.map((item) => ({
        category: item.categoryName,
        amount: item.amount.toString(),
      })),
    })
  })

  app.get("/api/financial/merchants", async (request, reply) => {
    const parsed = financialPeriodQuerySchema.safeParse(request.query)

    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: parsed.error.flatten(),
        },
      })
    }

    const { year, month } = resolvePeriod(parsed.data)

    const merchants = await financialService.getMerchantSummary(
      currentUser(request).id,
      year,
      month,
    )

    return reply.send({
      data: merchants
        .map((item) => ({
          merchant: item.merchant,
          amount: item.amount.toString(),
          transactionCount: item.transactionCount,
        }))
        .sort((a, b) => Number(b.amount) - Number(a.amount)),
    })
  })

  app.get("/api/financial/insights", async (request, reply) => {
    const parsed = financialPeriodQuerySchema.safeParse(request.query)

    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: parsed.error.flatten(),
        },
      })
    }

    const insights = await insightsService.getInsights(currentUser(request).id)

    return reply.send({
      data: insights,
    })
  })
}