import { describe, expect, it, vi } from "vitest"

import { pickLook } from "../src/modules/categories/category-looks.js"
import type { CategoryRepository } from "../src/modules/categories/category.repository.js"
import {
  CategoryExistsError,
  CategoryLimitError,
  CategoryNameError,
  CategoryNotFoundError,
  CategoryService,
  cleanCategoryName,
  MAX_OWN_CATEGORIES,
} from "../src/modules/categories/category.service.js"

const ME = "user-me"
const THEM = "user-them"

type Row = { id: string; userId: string | null; name: string; slug: string; glyph: string | null; tone: string | null }

function setup(extra: Row[] = []) {
  const rows: Row[] = [
    { id: "food", userId: null, name: "Food", slug: "food", glyph: null, tone: null },
    { id: "other", userId: null, name: "Other", slug: "other", glyph: null, tone: null },
    { id: "theirs", userId: THEM, name: "Crypto", slug: "crypto", glyph: "trend", tone: "indigo" },
    ...extra,
  ]
  const repository = {
    findById: vi.fn(async (id: string) => rows.find((row) => row.id === id) ?? null),
    findBySlug: vi.fn(async (slug: string) => rows.find((row) => row.slug === slug && row.userId === null) ?? null),
    findAll: vi.fn(async () => rows.filter((row) => row.userId === null)),
    findForUser: vi.fn(async (userId: string) => rows.filter((row) => row.userId === null || row.userId === userId)),
    countOwn: vi.fn(async (userId: string) => rows.filter((row) => row.userId === userId).length),
    create: vi.fn(async (input: Omit<Row, "id">) => {
      const row = { id: `new-${rows.length}`, ...input }
      rows.push(row)
      return row
    }),
    rename: vi.fn(async (id: string, input: Partial<Row>) => Object.assign(rows.find((row) => row.id === id)!, input)),
    deleteOwn: vi.fn(async () => ({ transactions: 4, budgets: 1, rules: 2 })),
    usage: vi.fn(async () => ({ transactions: 4, budgets: 1, rules: 2 })),
  }
  return { service: new CategoryService(repository as unknown as CategoryRepository), repository, rows }
}

describe("CategoryService", () => {
  it("makes one for this user only, tidies the name and picks its look", async () => {
    const { service, repository } = setup()
    const made = await service.create(ME, "  food and   suppliments ")
    expect(made).toMatchObject({ userId: ME, name: "Food and Suppliments", slug: "food-and-suppliments", glyph: "heart", tone: "teal" })
    expect(repository.create).toHaveBeenCalledWith(expect.objectContaining({ userId: ME }))
  })

  it("won't make a second of a name the user already has, built-in or their own", async () => {
    const { service } = setup([{ id: "gym", userId: ME, name: "Gym", slug: "gym", glyph: "dumbbell", tone: "teal" }])
    await expect(service.create(ME, "foods")).rejects.toBeInstanceOf(CategoryExistsError)
    await expect(service.create(ME, "GYM")).rejects.toMatchObject({ existing: { id: "gym" } })
    // Someone else's name is no clash.
    await expect(service.create(ME, "Crypto")).resolves.toMatchObject({ userId: ME, name: "Crypto" })
  })

  it("refuses empty, too long or letterless names, and too many", async () => {
    const { service } = setup()
    await expect(service.create(ME, "   ")).rejects.toBeInstanceOf(CategoryNameError)
    await expect(service.create(ME, "x".repeat(31))).rejects.toBeInstanceOf(CategoryNameError)
    await expect(service.create(ME, "123")).rejects.toBeInstanceOf(CategoryNameError)

    const many = Array.from({ length: MAX_OWN_CATEGORIES }, (_, i) => ({ id: `c${i}`, userId: ME, name: `Thing ${i}`, slug: `thing-${i}`, glyph: null, tone: null }))
    await expect(setup(many).service.create(ME, "One more")).rejects.toBeInstanceOf(CategoryLimitError)
  })

  it("lets a user use built-in categories and their own, never someone else's", async () => {
    const { service } = setup([{ id: "mine", userId: ME, name: "Gym", slug: "gym", glyph: null, tone: null }])
    expect(await service.findForUser(ME, "food")).toMatchObject({ name: "Food" })
    expect(await service.findForUser(ME, "mine")).toMatchObject({ name: "Gym" })
    expect(await service.findForUser(ME, "theirs")).toBeNull()
    expect(await service.findByNameForUser(ME, "crypto")).toBeNull()
    expect(await service.findByNameForUser(ME, "gym")).toMatchObject({ id: "mine" })
  })

  it("renames and deletes only the user's own; deleting moves things to Other", async () => {
    const { service, repository } = setup([{ id: "mine", userId: ME, name: "Gym", slug: "gym", glyph: null, tone: null }])
    expect(await service.rename(ME, "mine", "fitness")).toMatchObject({ name: "Fitness", glyph: "dumbbell" })
    await expect(service.rename(ME, "food", "Meals")).rejects.toBeInstanceOf(CategoryNotFoundError)
    await expect(service.delete(ME, "theirs")).rejects.toBeInstanceOf(CategoryNotFoundError)

    const result = await service.delete(ME, "mine")
    expect(repository.deleteOwn).toHaveBeenCalledWith(ME, "mine", "other")
    expect(result).toMatchObject({ movedTo: { name: "Other" }, transactions: 4 })
  })
})

describe("cleanCategoryName", () => {
  it("tidies spacing and capitals, keeping words someone cased", () => {
    expect(cleanCategoryName("food and suppliments")).toBe("Food and Suppliments")
    expect(cleanCategoryName("“kids' school”.")).toBe("Kids' School")
    expect(cleanCategoryName("car EMI")).toBe("Car EMI")
  })
})

describe("pickLook", () => {
  it.each([
    ["Food and Supplements", "heart"],
    ["Food and Suppliments", "heart"],
    ["Petrol", "fuel"],
    ["Kids School", "cap"],
    ["Gym", "dumbbell"],
    ["Dog food", "food"],
    ["Netflix and OTT", "play"],
    ["SIP", "trend"],
  ])("gives %s the %s icon", (name, glyph) => {
    expect(pickLook(name).glyph).toBe(glyph)
  })

  it("gives a name it doesn't know a steady colour", () => {
    expect(pickLook("Zorblax")).toEqual(pickLook("zorblax"))
    expect(pickLook("Zorblax").glyph).toBe("wallet")
  })
})
