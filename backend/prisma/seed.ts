import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../src/generated/prisma/client.js"
import { env } from "../config/env.js"

const adapter = new PrismaPg({
  connectionString: env.DATABASE_URL,
})

const prisma = new PrismaClient({ adapter })

const categories = [
  {
    name: "Food",
    slug: "food",
    icon: "🍔",
  },
  {
    name: "Groceries",
    slug: "groceries",
    icon: "🛒",
  },
  {
    name: "Transport",
    slug: "transport",
    icon: "🚗",
  },
  {
    name: "Fuel",
    slug: "fuel",
    icon: "⛽",
  },
  {
    name: "Shopping",
    slug: "shopping",
    icon: "🛍️",
  },
  {
    name: "Bills",
    slug: "bills",
    icon: "🧾",
  },
  {
    name: "Entertainment",
    slug: "entertainment",
    icon: "🎬",
  },
  {
    name: "Travel",
    slug: "travel",
    icon: "✈️",
  },
  {
    name: "Healthcare",
    slug: "healthcare",
    icon: "🏥",
  },
  {
    name: "EMI",
    slug: "emi",
    icon: "💳",
  },
  {
    name: "Investment",
    slug: "investment",
    icon: "📈",
  },
  {
    name: "Family",
    slug: "family",
    icon: "👨‍👩‍👧",
  },
  {
    name: "Salary",
    slug: "salary",
    icon: "💰",
  },
  {
    name: "Other",
    slug: "other",
    icon: "📦",
  },
]

async function main() {
  for (const category of categories) {
    await prisma.category.upsert({
      where: {
        slug: category.slug,
      },
      update: category,
      create: category,
    })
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
