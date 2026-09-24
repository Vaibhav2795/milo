/**
 * Match tiers, applied in order. A later tier never overrides an earlier one.
 * 1. Merchant names (exact text, then the longest brand inside the text)
 * 2. Multi-word descriptive phrases
 * 3. Specific keywords
 * 4. Generic keywords
 * 5. Other
 * Transaction type is not an input and is never changed here.
 * Income uses `salary`. Health uses `healthcare`. Investments use `investment`. Loans use `emi`.
 */
export type InferredTransactionType = "INCOME" | "EXPENSE" | "TRANSFER"

const DESCRIPTIVE_PHRASES = new Set([
  "general store",
  "bill payment",
  "ev charging",
  "charging station",
  "fuel station",
  "petrol pump",
  "gym membership",
  "cash withdrawal",
  "credit card",
  "debit card",
  "bank fee",
  "processing fee",
  "mutual fund",
  "salary credit",
  "interest received",
  "payment received",
  "rent received",
  "house rent",
  "maintenance fee",
  "security deposit",
  "income tax",
  "property tax",
  "road tax",
  "stamp duty",
  "pet shop",
  "pet food",
  "ac service",
  "travel reimbursement",
  "business expense",
  "upi transfer",
  "bank transfer",
  "self transfer",
  "own account",
  "transfer to",
  "transfer from",
  "sent to",
  "received from",
  "car service",
  "bike service",
  "car wash",
  "spare parts",
  "online payment",
])

const GENERIC_KEYWORDS = new Set([
  "food",
  "delivery",
  "cash",
  "credit",
  "transfer",
  "bank",
  "banking",
  "water",
  "gas",
  "power",
  "rent",
  "general",
  "premium",
  "charges",
  "interest",
  "wallet",
  "course",
  "books",
  "repair",
  "cleaning",
  "client",
  "office",
  "business",
  "flat",
  "pg",
  "vi",
  "coin",
  "jio",
  "act",
  "family",
  "payment",
  "merchant",
  "pos",
  "unknown",
  "miscellaneous",
])
const MERCHANT_CATEGORY_KEYWORDS: Array<{
  slug: string
  phrases: string[]
  keywords: string[]
}> = [
  {
    slug: "groceries",
    phrases: [
      "blinkit",
      "zepto",
      "bigbasket",
      "instamart",
      "jiomart",
      "dmart",
      "spencers",
      "reliance fresh",
      "natures basket",
      "star bazaar",
      "easyday",
      "vishal mega mart",
      "smart bazaar",
      "ratnadeep",
      "general store",
      "more",
    ],
    keywords: [
      "grocery",
      "groceries",
      "supermarket",
      "kirana",
      "vegetables",
      "fruits",
      "milk",
      "dairy",
    ],
  },
  {
    slug: "food",
    phrases: [
      "swiggy",
      "zomato",
      "eatsure",
      "dominos",
      "pizza hut",
      "mcdonalds",
      "kfc",
      "burger king",
      "subway",
      "starbucks",
      "haldiram",
      "barbeque nation",
      "behrouz",
      "faasos",
      "ovenstory",
      "freshmenu",
    ],
    keywords: [
      "restaurant",
      "cafe",
      "food",
      "dining",
      "lunch",
      "dinner",
      "breakfast",
      "takeaway",
      "delivery",
      "bakery",
      "sweets",
      "biryani",
      "pizza",
      "burger",
    ],
  },
  {
    slug: "bills",
    phrases: [
      "bescom",
      "bses",
      "tata power",
      "adani electricity",
      "jbvnl",
      "airtel",
      "vodafone",
      "bsnl",
      "hathway",
      "act",
      "indane",
      "bharat gas",
      "hp gas",
      "bill payment",
    ],
    keywords: [
      "electricity",
      "power",
      "wifi",
      "internet",
      "broadband",
      "jio",
      "vi",
      "water",
      "gas",
      "png",
      "lpg",
      "utility",
    ],
  },
  {
    slug: "fuel",
    phrases: [
      "indianoil",
      "iocl",
      "hpcl",
      "bharat petroleum",
      "bpcl",
      "reliance petroleum",
      "nayara",
      "shell",
      "essar",
      "ev charging",
      "charging station",
      "fuel station",
      "petrol pump",
    ],
    keywords: ["petrol", "diesel", "fuel", "cng"],
  },
  {
    slug: "transport",
    phrases: [
      "uber",
      "ola",
      "rapido",
      "blusmart",
      "namma yatri",
      "indrive",
      "meru",
      "dmrc",
      "bmtc",
      "irctc",
      "fastag",
    ],
    keywords: [
      "cab",
      "taxi",
      "auto",
      "rickshaw",
      "metro",
      "bus",
      "train",
      "railway",
      "parking",
      "toll",
    ],
  },
  {
    slug: "entertainment",
    phrases: [
      "netflix",
      "spotify",
      "amazon prime",
      "prime video",
      "prime",
      "hotstar",
      "jiohotstar",
      "sonyliv",
      "zee5",
      "youtube premium",
      "youtube",
      "apple music",
      "gaana",
      "jiosaavn",
      "bookmyshow",
      "pvr",
      "inox",
      "playstation",
      "steam",
      "xbox",
    ],
    keywords: ["cinema", "movie", "gaming"],
  },
  {
    slug: "shopping",
    phrases: [
      "amazon",
      "flipkart",
      "myntra",
      "ajio",
      "meesho",
      "tata cliq",
      "nykaa",
      "snapdeal",
      "shoppers stop",
      "lifestyle",
      "pantaloons",
      "reliance trends",
      "westside",
      "decathlon",
      "croma",
      "reliance digital",
      "vijay sales",
    ],
    keywords: ["electronics", "clothing", "clothes", "shoes", "fashion", "apparel"],
  },
  {
    slug: "family",
    phrases: [],
    keywords: [
      "mom",
      "mother",
      "mummy",
      "maa",
      "papa",
      "dad",
      "father",
      "brother",
      "bhai",
      "sister",
      "behen",
      "bahen",
      "bahan",
      "parents",
      "family",
      "son",
      "daughter",
      "wife",
      "husband",
      "spouse",
      "uncle",
      "aunty",
      "chacha",
      "chachi",
      "mama",
      "mami",
      "bua",
      "fufa",
      "nanaji",
      "naniji",
      "dadiji",
      "dadaji",
    ],
  },
  {
    slug: "healthcare",
    phrases: [
      "apollo",
      "fortis",
      "max hospital",
      "medanta",
      "aiims",
      "practo",
      "1mg",
      "tata 1mg",
      "pharmeasy",
      "netmeds",
      "pharmarack",
    ],
    keywords: [
      "medicine",
      "medical",
      "pharmacy",
      "hospital",
      "doctor",
      "clinic",
      "dentist",
      "dental",
      "lab",
      "diagnostic",
      "pathology",
      "health",
      "consultation",
    ],
  },
  {
    slug: "fitness",
    phrases: [
      "cult fit",
      "cult",
      "golds gym",
      "anytime fitness",
      "fitness first",
      "gym membership",
    ],
    keywords: [
      "gym",
      "fitness",
      "workout",
      "trainer",
      "yoga",
      "pilates",
      "sports",
      "swimming",
    ],
  },
  {
    slug: "travel",
    phrases: [
      "makemytrip",
      "mmt",
      "goibibo",
      "booking com",
      "airbnb",
      "agoda",
      "cleartrip",
      "easemytrip",
      "yatra",
      "indigo",
      "air india",
      "vistara",
      "akasa",
      "spicejet",
    ],
    keywords: ["hotel", "hostel", "resort", "flight", "airfare", "travel", "tourism"],
  },
  {
    slug: "finance",
    phrases: [
      "cash withdrawal",
      "credit card",
      "debit card",
      "bank fee",
      "processing fee",
    ],
    keywords: [
      "bank",
      "banking",
      "atm",
      "upi",
      "interest",
      "charges",
      "insurance",
      "lic",
      "premium",
    ],
  },
  {
    slug: "emi",
    phrases: [],
    keywords: ["loan", "emi"],
  },
  {
    slug: "investment",
    phrases: [
      "zerodha",
      "groww",
      "upstox",
      "angel one",
      "kuvera",
      "et money",
      "mutual fund",
      "paytm money",
    ],
    keywords: ["sip", "mf", "stocks", "equity", "investment", "demat", "brokerage", "dividend", "coin"],
  },
  {
    slug: "salary",
    phrases: [
      "salary credit",
      "interest received",
      "payment received",
      "rent received",
    ],
    keywords: [
      "salary",
      "payroll",
      "credited",
      "credit",
      "reimbursement",
      "refund",
      "cashback",
      "bonus",
      "incentive",
      "commission",
      "freelance",
    ],
  },
  {
    slug: "rent",
    phrases: ["house rent", "maintenance fee", "security deposit"],
    keywords: [
      "rent",
      "landlord",
      "apartment",
      "society",
      "maintenance",
      "property",
      "housing",
      "flat",
      "pg",
    ],
  },
  {
    slug: "education",
    phrases: ["physicswallah"],
    keywords: [
      "school",
      "college",
      "university",
      "tuition",
      "coaching",
      "course",
      "udemy",
      "coursera",
      "unacademy",
      "byju",
      "byjus",
      "education",
      "books",
      "stationery",
      "exam",
      "certification",
    ],
  },
  {
    slug: "government",
    phrases: ["income tax", "property tax", "road tax", "stamp duty"],
    keywords: [
      "gst",
      "tds",
      "challan",
      "municipal",
      "passport",
      "visa",
      "government",
      "govt",
      "seva",
      "registration",
    ],
  },
  {
    slug: "pets",
    phrases: ["pet shop", "pet food", "royal canin", "pedigree"],
    keywords: ["pet", "dog", "cat", "veterinary", "vet", "petcare"],
  },
  {
    slug: "personal-care",
    phrases: ["lakme"],
    keywords: [
      "salon",
      "haircut",
      "barber",
      "spa",
      "massage",
      "grooming",
      "beauty",
      "parlour",
      "manicure",
      "pedicure",
      "skincare",
      "cosmetics",
    ],
  },
  {
    slug: "home-services",
    phrases: ["urban company", "urbanclap", "ac service"],
    keywords: [
      "electrician",
      "plumber",
      "carpenter",
      "appliance repair",
      "cleaning",
      "pest control",
      "laundry",
      "dry cleaning",
      "maid",
      "house help",
      "repair",
    ],
  },
  {
    slug: "gifts",
    phrases: [],
    keywords: [
      "gift",
      "gifting",
      "donation",
      "charity",
      "ngo",
      "temple",
      "church",
      "mosque",
      "gurudwara",
      "contribution",
      "fundraiser",
    ],
  },
  {
    slug: "software",
    phrases: [
      "github",
      "gitlab",
      "vercel",
      "aws",
      "google cloud",
      "azure",
      "digitalocean",
      "railway",
      "openai",
      "cursor",
      "figma",
      "notion",
      "slack",
      "zoom",
      "dropbox",
      "google one",
      "icloud",
      "adobe",
      "canva",
    ],
    keywords: ["subscription", "saas", "domain", "hosting", "software"],
  },
  {
    slug: "work",
    phrases: ["travel reimbursement", "business expense", "wework"],
    keywords: [
      "office",
      "business",
      "client",
      "vendor",
      "supplier",
      "professional",
      "consulting",
      "freelancer",
      "coworking",
      "printing",
    ],
  },
  {
    slug: "transfers",
    phrases: [
      "upi transfer",
      "bank transfer",
      "self transfer",
      "own account",
      "transfer to",
      "transfer from",
      "sent to",
      "received from",
      "google pay",
      "phonepe",
      "paytm",
      "gpay",
    ],
    keywords: ["neft", "rtgs", "imps", "transfer", "wallet"],
  },
  {
    slug: "vehicle",
    phrases: [
      "car service",
      "bike service",
      "royal enfield",
      "tata motors",
      "car wash",
      "spare parts",
    ],
    keywords: [
      "mechanic",
      "honda",
      "maruti",
      "hyundai",
      "toyota",
      "yamaha",
      "bajaj",
      "puc",
      "servicing",
      "tyre",
      "battery",
      "detailing",
    ],
  },
  {
    slug: "other",
    phrases: ["online payment"],
    keywords: ["miscellaneous", "general", "cash", "unknown", "merchant", "pos"],
  },
]

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")
}

function matchesKeyword(normalized: string, keyword: string): boolean {
  const needle = normalize(keyword)

  if (!needle) {
    return false
  }

  if (needle === "more") {
    return normalized === "more" || normalized.startsWith("more ")
  }

  const pattern = new RegExp(`(^| )${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( |$)`)
  return pattern.test(normalized)
}

function bestMatch(
  normalized: string,
  patterns: (rule: (typeof MERCHANT_CATEGORY_KEYWORDS)[number]) => string[],
): string | null {
  let best: { slug: string; length: number; exact: boolean } | null = null

  for (const rule of MERCHANT_CATEGORY_KEYWORDS) {
    if (rule.slug === "other") {
      continue
    }

    for (const pattern of patterns(rule)) {
      if (!matchesKeyword(normalized, pattern)) {
        continue
      }

      const needle = normalize(pattern)
      const exact = normalized === needle
      const length = needle.length

      if (
        !best ||
        (exact && !best.exact) ||
        (exact === best.exact && length > best.length)
      ) {
        best = { slug: rule.slug, length, exact }
      }
    }
  }

  return best?.slug ?? null
}

export function inferCategorySlug(merchant: string | null | undefined): string {
  if (!merchant) {
    return "other"
  }

  const normalized = normalize(merchant)

  if (!normalized) {
    return "other"
  }

  const merchantMatch = bestMatch(normalized, (rule) =>
    rule.phrases.filter((phrase) => !DESCRIPTIVE_PHRASES.has(phrase)),
  )

  if (merchantMatch) {
    return merchantMatch
  }

  const phraseMatch = bestMatch(normalized, (rule) =>
    rule.phrases.filter((phrase) => DESCRIPTIVE_PHRASES.has(phrase)),
  )

  if (phraseMatch) {
    return phraseMatch
  }

  const specificKeyword = bestMatch(normalized, (rule) =>
    rule.keywords.filter((keyword) => !GENERIC_KEYWORDS.has(keyword)),
  )

  if (specificKeyword) {
    return specificKeyword
  }

  const genericKeyword = bestMatch(normalized, (rule) =>
    rule.keywords.filter((keyword) => GENERIC_KEYWORDS.has(keyword)),
  )

  if (genericKeyword) {
    return genericKeyword
  }

  return "other"
}

export function classifyTransaction(input: {
  type: InferredTransactionType
  merchant: string | null | undefined
}): { type: InferredTransactionType; category: string } {
  return {
    type: input.type,
    category: inferCategorySlug(input.merchant),
  }
}
