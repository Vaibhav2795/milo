import type { Category } from "../../generated/prisma/client.js"
import { pickLook } from "./category-looks.js"
import { CategoryRepository } from "./category.repository.js"

/** A user can't use a name that's already one of theirs or a built-in one. */
export class CategoryExistsError extends Error {
  constructor(readonly existing: Category) {
    super(`You already have ${existing.name}.`)
    this.name = "CategoryExistsError"
  }
}

export class CategoryNameError extends Error {
  constructor(message = "Give the category a name, up to 30 letters.") {
    super(message)
    this.name = "CategoryNameError"
  }
}

export class CategoryLimitError extends Error {
  constructor() {
    super(`You can make up to ${MAX_OWN_CATEGORIES} categories.`)
    this.name = "CategoryLimitError"
  }
}

export class CategoryNotFoundError extends Error {
  constructor() {
    super("Category not found")
    this.name = "CategoryNotFoundError"
  }
}

export const MAX_OWN_CATEGORIES = 30
export const MAX_CATEGORY_NAME = 30

/**
 * "food and suppliments" → "Food and Suppliments": spaces tidied, the first
 * letter of each word raised; words people cased themselves ("EMI", "iPhone") stay.
 */
export function cleanCategoryName(raw: string): string {
  const name = raw.replace(/\s+/g, " ").trim().replace(/^["'“”‘’]+|["'“”‘’.!?]+$/g, "").trim()
  const small = new Set(["and", "or", "of", "for", "the", "to", "in", "on", "at", "a", "an", "&"])
  return name
    .split(" ")
    .map((word, index) => {
      if (word !== word.toLowerCase()) return word
      if (index > 0 && small.has(word)) return word
      return word.charAt(0).toUpperCase() + word.slice(1)
    })
    .join(" ")
}

export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "category"
  )
}

/** Two names count as the same when they differ only in case, spacing, "&"/"and" or a trailing s. */
function sameName(a: string, b: string): boolean {
  const key = (name: string) => slugify(name).replace(/s$/, "")
  return key(a) === key(b)
}

export class CategoryService {
  constructor(private readonly categoryRepository: CategoryRepository) {}

  /** Any category by id, whoever it belongs to. For ids the server itself holds (rules, transactions). */
  async getCategoryById(id: string) {
    return this.categoryRepository.findById(id)
  }

  /** A built-in category by slug. */
  async getCategoryBySlug(slug: string) {
    return this.categoryRepository.findBySlug(slug)
  }

  /** Built-in categories only. */
  async getCategories() {
    return this.categoryRepository.findAll()
  }

  /** What a user can choose from: the built-in categories and their own. */
  async listForUser(userId: string) {
    return this.categoryRepository.findForUser(userId)
  }

  /**
   * The category with this id if this user may use it (built-in, or theirs),
   * otherwise null. Every id a user sends goes through here.
   */
  async findForUser(userId: string, id: string) {
    const category = await this.categoryRepository.findById(id)
    if (!category) return null
    return category.userId === null || category.userId === userId ? category : null
  }

  /** "food", "Food & Supplements", "supplements": the user's category by name or slug. */
  async findByNameForUser(userId: string, name: string) {
    const categories = await this.categoryRepository.findForUser(userId)
    const exact = categories.find((category) => category.name.toLowerCase() === name.trim().toLowerCase() || category.slug === name.trim().toLowerCase())
    if (exact) return exact
    // Their own first: "supplements" is their "Food and Supplements" before anything built in.
    const own = categories.filter((category) => category.userId !== null)
    return [...own, ...categories.filter((category) => category.userId === null)].find((category) => sameName(category.name, name)) ?? null
  }

  async create(userId: string, rawName: string) {
    const name = cleanCategoryName(rawName)
    if (!name || name.length > MAX_CATEGORY_NAME || !/\p{L}/u.test(name)) throw new CategoryNameError()

    const existing = (await this.categoryRepository.findForUser(userId)).find((category) => sameName(category.name, name))
    if (existing) throw new CategoryExistsError(existing)
    if ((await this.categoryRepository.countOwn(userId)) >= MAX_OWN_CATEGORIES) throw new CategoryLimitError()

    return this.categoryRepository.create({ userId, name, slug: slugify(name), ...pickLook(name) })
  }

  async rename(userId: string, id: string, rawName: string) {
    const category = await this.ownCategory(userId, id)
    const name = cleanCategoryName(rawName)
    if (!name || name.length > MAX_CATEGORY_NAME || !/\p{L}/u.test(name)) throw new CategoryNameError()
    const clash = (await this.categoryRepository.findForUser(userId)).find((other) => other.id !== id && sameName(other.name, name))
    if (clash) throw new CategoryExistsError(clash)
    return this.categoryRepository.rename(category.id, { name, slug: slugify(name), ...pickLook(name) })
  }

  /** How much uses it: shown before deleting. */
  async usage(userId: string, id: string) {
    await this.ownCategory(userId, id)
    return this.categoryRepository.usage(userId, id)
  }

  /** Deletes one of the user's own categories; its transactions move to Other. */
  async delete(userId: string, id: string) {
    const category = await this.ownCategory(userId, id)
    const other = await this.categoryRepository.findBySlug("other")
    if (!other) throw new Error("The built-in Other category is missing")
    const moved = await this.categoryRepository.deleteOwn(userId, category.id, other.id)
    return { category, movedTo: other, ...moved }
  }

  /** Only a user's own categories can be renamed or deleted. */
  private async ownCategory(userId: string, id: string) {
    const category = await this.categoryRepository.findById(id)
    if (!category || category.userId !== userId) throw new CategoryNotFoundError()
    return category
  }
}
