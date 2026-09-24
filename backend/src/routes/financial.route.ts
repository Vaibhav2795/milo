import type { FastifyPluginAsync } from "fastify"

import { financialService, insightsService } from "../modules/index.js"
import { financialQuerySchema } from "../modules/financial/financial.schemas.js"

function resolvePeriod(input: { year?: number; month?: number }) {
  const now = new Date()

  return {
    year: input.year ?? now.getUTCFullYear(),
    month: input.month ?? now.getUTCMonth() + 1,
  }
}

export const financialRoute: FastifyPluginAsync = async (app) => {
  app.get("/api/financial/summary", async (request, reply) => {
    const parsed = financialQuerySchema.safeParse(request.query)

    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: parsed.error.flatten(),
        },
      })
    }

    const { userId } = parsed.data
    const { year, month } = resolvePeriod(parsed.data)

    const summary = await financialService.getMonthlySummary(
      userId,
      year,
      month,
    )

    return reply.send({
      data: summary,
    })
  })

  app.get("/api/financial/categories", async (request, reply) => {
    const parsed = financialQuerySchema.safeParse(request.query)

    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: parsed.error.flatten(),
        },
      })
    }

    const { userId } = parsed.data
    const { year, month } = resolvePeriod(parsed.data)

    const categories = await financialService.getCategorySummary(
      userId,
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
    const parsed = financialQuerySchema.safeParse(request.query)

    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: parsed.error.flatten(),
        },
      })
    }

    const { userId } = parsed.data
    const { year, month } = resolvePeriod(parsed.data)

    const merchants = await financialService.getMerchantSummary(
      userId,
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
    const parsed = financialQuerySchema.safeParse(request.query)

    if (!parsed.success) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid query parameters",
          details: parsed.error.flatten(),
        },
      })
    }

    const insights = await insightsService.getInsights(parsed.data.userId)

    return reply.send({
      data: insights,
    })
  })
}