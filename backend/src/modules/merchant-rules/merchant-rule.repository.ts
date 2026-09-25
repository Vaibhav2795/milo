import type { PrismaClient } from "../../generated/prisma/client.js"

export class MerchantRuleRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async upsert(input: {
    userId: string
    merchantPattern: string
    canonicalMerchant: string
    categoryId: string
  }) {
    return this.prisma.userMerchantRule.upsert({
      where: {
        userId_merchantPattern: {
          userId: input.userId,
          merchantPattern: input.merchantPattern,
        },
      },
      create: input,
      update: {
        canonicalMerchant: input.canonicalMerchant,
        categoryId: input.categoryId,
      },
      include: { category: true },
    })
  }

  async listByUser(userId: string) {
    return this.prisma.userMerchantRule.findMany({
      where: { userId },
      include: { category: true },
      orderBy: { canonicalMerchant: "asc" },
    })
  }

  async findByPattern(userId: string, merchantPattern: string) {
    return this.prisma.userMerchantRule.findUnique({
      where: {
        userId_merchantPattern: { userId, merchantPattern },
      },
      include: { category: true },
    })
  }

  async deleteByPattern(userId: string, merchantPattern: string) {
    const result = await this.prisma.userMerchantRule.deleteMany({
      where: { userId, merchantPattern },
    })

    return result.count > 0
  }
}
