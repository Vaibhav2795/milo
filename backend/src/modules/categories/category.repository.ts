import type { PrismaClient } from "../../generated/prisma/client.js"

export class CategoryRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string) {
    return this.prisma.category.findUnique({
      where: { id },
    })
  }

  async findBySlug(slug: string) {
    return this.prisma.category.findUnique({
      where: { slug },
    })
  }

  async findAll() {
    return this.prisma.category.findMany({
      orderBy: {
        name: "asc",
      },
    })
  }
}
