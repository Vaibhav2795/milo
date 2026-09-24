import type { FastifyPluginAsync } from "fastify"

import { categoryService } from "../modules/index.js"

export const categoriesRoute: FastifyPluginAsync = async (app) => {
  app.get("/api/categories", async () => {
    const categories = await categoryService.getCategories()

    return {
      data: categories.map((category) => ({
        id: category.id,
        name: category.name,
        slug: category.slug,
        icon: category.icon,
      })),
    }
  })
}
