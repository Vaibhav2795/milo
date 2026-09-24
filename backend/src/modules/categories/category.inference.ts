const MERCHANT_CATEGORY_KEYWORDS: Array<{
  slug: string
  keywords: string[]
}> = [
  {
    slug: "food",
    keywords: ["swiggy", "zomato", "restaurant", "food"],
  },
  {
    slug: "bills",
    keywords: ["electricity", "wifi", "internet", "water"],
  },
  {
    slug: "fuel",
    keywords: ["petrol", "fuel"],
  },
  {
    slug: "transport",
    keywords: ["uber", "ola", "metro", "bus"],
  },
  {
    slug: "entertainment",
    keywords: ["netflix", "prime", "spotify"],
  },
  {
    slug: "shopping",
    keywords: ["amazon", "flipkart"],
  },
  {
    slug: "family",
    keywords: ["mom", "mother", "dad", "father", "parents", "brother", "sister"],
  },
]

export function inferCategorySlug(merchant: string | null | undefined): string {
  if (!merchant) {
    return "other"
  }

  const normalized = merchant.trim().toLowerCase()

  if (!normalized) {
    return "other"
  }

  for (const rule of MERCHANT_CATEGORY_KEYWORDS) {
    if (rule.keywords.some((keyword) => normalized.includes(keyword))) {
      return rule.slug
    }
  }

  return "other"
}
