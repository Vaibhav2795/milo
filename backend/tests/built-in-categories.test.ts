import { describe, expect, it, vi } from "vitest"

import { BUILT_IN_CATEGORIES, ensureBuiltInCategories } from "../src/modules/categories/built-in-categories.js"

function fakePrisma(existingSlugs: string[], createError?: unknown) {
  const created: string[] = []
  return {
    created,
    category: {
      findMany: vi.fn(async () => existingSlugs.map((slug) => ({ slug }))),
      create: vi.fn(async ({ data }: { data: { slug: string } }) => {
        if (createError) throw createError
        created.push(data.slug)
        return data
      }),
    },
  }
}

describe("built-in categories", () => {
  it("creates every default on an empty database", async () => {
    const prisma = fakePrisma([])
    expect(await ensureBuiltInCategories(prisma as never)).toBe(BUILT_IN_CATEGORIES.length)
    expect(prisma.created).toContain("food")
    expect(prisma.created).toContain("emi")
  })

  it("creates only what's missing, and nothing when all are there", async () => {
    const some = fakePrisma(["salary", "food"])
    await ensureBuiltInCategories(some as never)
    expect(some.created).not.toContain("salary")
    expect(some.created).toHaveLength(BUILT_IN_CATEGORIES.length - 2)

    const all = fakePrisma(BUILT_IN_CATEGORIES.map((category) => category.slug))
    expect(await ensureBuiltInCategories(all as never)).toBe(0)
    expect(all.category.create).not.toHaveBeenCalled()
  })

  it("lets a second server starting at once win the race", async () => {
    const racing = fakePrisma([], { code: "P2002" })
    await expect(ensureBuiltInCategories(racing as never)).resolves.toBe(0)
    await expect(ensureBuiltInCategories(fakePrisma([], new Error("db down")) as never)).rejects.toThrow("db down")
  })
})
