import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../src/generated/prisma/client.js"
import { env } from "../config/env.js"
import { BUILT_IN_CATEGORIES as categories } from "../src/modules/categories/built-in-categories.js"

const adapter = new PrismaPg({
  connectionString: env.DATABASE_URL,
})

const prisma = new PrismaClient({ adapter })


async function main() {
  // Built-in categories have no user; slugs are unique among them (a partial index).
  for (const category of categories) {
    const existing = await prisma.category.findFirst({ where: { slug: category.slug, userId: null } })
    if (existing) await prisma.category.update({ where: { id: existing.id }, data: category })
    else await prisma.category.create({ data: category })
  }

  console.log(`Seeded ${categories.length} categories.`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
