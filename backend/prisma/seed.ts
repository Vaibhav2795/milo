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
  {
    name: "Fitness",
    slug: "fitness",
    icon: "💪",
  },
  {
    name: "Finance",
    slug: "finance",
    icon: "🏦",
  },
  {
    name: "Rent",
    slug: "rent",
    icon: "🏠",
  },
  {
    name: "Education",
    slug: "education",
    icon: "📚",
  },
  {
    name: "Government",
    slug: "government",
    icon: "🧾",
  },
  {
    name: "Pets",
    slug: "pets",
    icon: "🐶",
  },
  {
    name: "Personal Care",
    slug: "personal-care",
    icon: "💇",
  },
  {
    name: "Home Services",
    slug: "home-services",
    icon: "🔧",
  },
  {
    name: "Gifts",
    slug: "gifts",
    icon: "🎁",
  },
  {
    name: "Software",
    slug: "software",
    icon: "💻",
  },
  {
    name: "Work",
    slug: "work",
    icon: "🧑‍💼",
  },
  {
    name: "Transfers",
    slug: "transfers",
    icon: "💸",
  },
  {
    name: "Vehicle",
    slug: "vehicle",
    icon: "🚗",
  },
]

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
