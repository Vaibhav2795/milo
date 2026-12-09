import type { PrismaClient } from "../../generated/prisma/client.js"

export class CategoryRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string) {
    return this.prisma.category.findUnique({
      where: { id },
    })
  }

  /** A built-in category by its slug ("food", "other"). */
  async findBySlug(slug: string) {
    return this.prisma.category.findFirst({
      where: { slug, userId: null },
    })
  }

  /** Built-in categories only. */
  async findAll() {
    return this.prisma.category.findMany({
      where: { userId: null },
      orderBy: { name: "asc" },
    })
  }

  /** The built-in categories and this user's own. */
  async findForUser(userId: string) {
    return this.prisma.category.findMany({
      where: { OR: [{ userId: null }, { userId }] },
      orderBy: { name: "asc" },
    })
  }

  async countOwn(userId: string) {
    return this.prisma.category.count({ where: { userId } })
  }

  async create(input: { userId: string; name: string; slug: string; glyph: string; tone: string }) {
    return this.prisma.category.create({ data: input })
  }

  async rename(id: string, input: { name: string; slug: string; glyph: string; tone: string }) {
    return this.prisma.category.update({ where: { id }, data: input })
  }

  /**
   * Deletes a user's own category. What used it moves to `fallbackId` ("Other");
   * budgets and merchant rules for it go, since they only make sense for it.
   */
  async deleteOwn(userId: string, id: string, fallbackId: string) {
    return this.prisma.$transaction(async (tx) => {
      const moved = await tx.transaction.updateMany({ where: { userId, categoryId: id }, data: { categoryId: fallbackId } })
      await tx.recurringTransaction.updateMany({ where: { userId, categoryId: id }, data: { categoryId: fallbackId } })
      const budgets = await tx.budget.deleteMany({ where: { userId, categoryId: id } })
      const rules = await tx.userMerchantRule.deleteMany({ where: { userId, categoryId: id } })
      await tx.category.delete({ where: { id } })
      return { transactions: moved.count, budgets: budgets.count, rules: rules.count }
    })
  }

  async usage(userId: string, id: string) {
    const [transactions, budgets, rules] = await Promise.all([
      this.prisma.transaction.count({ where: { userId, categoryId: id } }),
      this.prisma.budget.count({ where: { userId, categoryId: id } }),
      this.prisma.userMerchantRule.count({ where: { userId, categoryId: id } }),
    ])
    return { transactions, budgets, rules }
  }
}
