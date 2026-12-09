import type { FastifyPluginAsync, FastifyReply } from "fastify"
import { z } from "zod"

import type { Category } from "../generated/prisma/client.js"
import { currentUser, requireAuth } from "../modules/auth/require-auth.js"
import {
  CategoryExistsError,
  CategoryLimitError,
  CategoryNameError,
  CategoryNotFoundError,
  MAX_CATEGORY_NAME,
} from "../modules/categories/category.service.js"
import { categoryService } from "../modules/index.js"

const nameSchema = z.object({ name: z.string().trim().min(1).max(MAX_CATEGORY_NAME * 2) }).strict()
const idSchema = z.object({ id: z.string().uuid() })

/** What the app shows: the built-in ones carry no icon of their own (the app knows them by name). */
export function categoryView(category: Category) {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    icon: category.icon,
    glyph: category.glyph,
    tone: category.tone,
    custom: category.userId !== null,
  }
}

/**
 * Categories: the built-in ones and each user's own. A user can make, rename
 * and delete their own; built-in ones can't be changed.
 */
export const categoriesRoute: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAuth)

  app.get("/api/categories", async (request) => {
    const categories = await categoryService.listForUser(currentUser(request).id)
    return { data: categories.map(categoryView) }
  })

  app.post("/api/categories", async (request, reply) => {
    const body = nameSchema.safeParse(request.body)
    if (!body.success) return invalid(reply, "Give the category a name.")
    try {
      const category = await categoryService.create(currentUser(request).id, body.data.name)
      return reply.status(201).send({ data: categoryView(category) })
    } catch (error) {
      return categoryError(error, reply)
    }
  })

  app.patch("/api/categories/:id", async (request, reply) => {
    const params = idSchema.safeParse(request.params)
    const body = nameSchema.safeParse(request.body)
    if (!params.success) return notFound(reply)
    if (!body.success) return invalid(reply, "Give the category a name.")
    try {
      const category = await categoryService.rename(currentUser(request).id, params.data.id, body.data.name)
      return { data: categoryView(category) }
    } catch (error) {
      return categoryError(error, reply)
    }
  })

  // What deleting would touch, so the app can say it before asking.
  app.get("/api/categories/:id/usage", async (request, reply) => {
    const params = idSchema.safeParse(request.params)
    if (!params.success) return notFound(reply)
    try {
      return { data: await categoryService.usage(currentUser(request).id, params.data.id) }
    } catch (error) {
      return categoryError(error, reply)
    }
  })

  app.delete("/api/categories/:id", async (request, reply) => {
    const params = idSchema.safeParse(request.params)
    if (!params.success) return notFound(reply)
    try {
      const result = await categoryService.delete(currentUser(request).id, params.data.id)
      return {
        data: {
          movedTo: categoryView(result.movedTo),
          transactions: result.transactions,
          budgets: result.budgets,
          rules: result.rules,
        },
      }
    } catch (error) {
      return categoryError(error, reply)
    }
  })
}

function invalid(reply: FastifyReply, message: string) {
  return reply.status(400).send({ error: { code: "VALIDATION_ERROR", message } })
}

function notFound(reply: FastifyReply) {
  return reply.status(404).send({ error: { code: "NOT_FOUND", message: "Category not found" } })
}

function categoryError(error: unknown, reply: FastifyReply) {
  if (error instanceof CategoryExistsError) {
    // The one they meant is already there: the app can just use it.
    return reply.status(409).send({
      error: { code: "CATEGORY_EXISTS", message: error.message },
      data: categoryView(error.existing),
    })
  }
  if (error instanceof CategoryNameError) return invalid(reply, error.message)
  if (error instanceof CategoryLimitError) {
    return reply.status(400).send({ error: { code: "CATEGORY_LIMIT", message: error.message } })
  }
  if (error instanceof CategoryNotFoundError) return notFound(reply)
  throw error
}
