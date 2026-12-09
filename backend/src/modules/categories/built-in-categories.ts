import type { PrismaClient } from "../../generated/prisma/client.js"

/**
 * The categories every user starts with (no owner: shared by all). The seed
 * script and the server both use this list, so a new database gets them
 * whether or not anyone remembered to seed it.
 */
export const BUILT_IN_CATEGORIES: { name: string; slug: string; icon: string }[] = [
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

/**
 * Creates any built-in category that's missing. Existing ones are left as they
 * are, so this is cheap to run on every start. Returns how many it made.
 */
export async function ensureBuiltInCategories(prisma: Pick<PrismaClient, "category">): Promise<number> {
  const existing = await prisma.category.findMany({ where: { userId: null }, select: { slug: true } })
  const have = new Set(existing.map((category) => category.slug))
  const missing = BUILT_IN_CATEGORIES.filter((category) => !have.has(category.slug))
  let made = 0
  for (const category of missing) {
    try {
      await prisma.category.create({ data: category })
      made++
    } catch (error) {
      // Another server starting at the same moment made it first: that's fine.
      if (!(typeof error === "object" && error !== null && "code" in error && error.code === "P2002")) throw error
    }
  }
  return made
}
