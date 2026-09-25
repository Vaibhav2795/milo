const merchantAliases: Record<string, string> = {
  blinkit: "Blinkit",
  binkit: "Blinkit",
  "blinkit internet pvt ltd": "Blinkit",
  "blinkit online": "Blinkit",
  swiggy: "Swiggy",
  "swiggy food": "Swiggy",
  "swiggy india": "Swiggy",
  uber: "Uber",
  "uber india": "Uber",
  zomato: "Zomato",
  zepto: "Zepto",
  amazon: "Amazon",
}

export function normalizeMerchant(merchant: string | null | undefined): string | null {
  if (merchant == null) {
    return null
  }

  const cleaned = merchant
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^[*.,:;|/\\_-]+|[*.,:;|/\\_-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()

  if (!cleaned) {
    return null
  }

  const key = cleaned
    .toLowerCase()
    .replace(/[*_/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()

  return merchantAliases[key] ?? cleaned
}
