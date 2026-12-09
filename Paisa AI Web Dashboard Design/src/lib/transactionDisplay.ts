import { isGlyphName, isTone, type GlyphName, type Tone } from "../components/Glyph"
import type { TransactionType } from "../types/dashboard"

export const transactionTypeStyle: Record<TransactionType, { background: string; color: string }> = {
  EXPENSE: { background: "var(--tint-grey)", color: "var(--color-expense)" },
  INCOME: { background: "var(--tint-green)", color: "var(--color-income)" },
  TRANSFER: { background: "var(--color-transfer-soft)", color: "var(--color-transfer)" },
}

/** Each category gets a hue, so a list can be scanned by colour as well as by name. */
const CATEGORY_TONE: Record<string, Tone> = {
  Food: "amber",
  Groceries: "green",
  Transport: "blue",
  Fuel: "blue",
  Vehicle: "blue",
  Shopping: "pink",
  Bills: "yellow",
  Rent: "yellow",
  EMI: "yellow",
  "Home Services": "yellow",
  Entertainment: "purple",
  Travel: "sky",
  Healthcare: "teal",
  Fitness: "teal",
  "Personal Care": "teal",
  Education: "indigo",
  Investment: "indigo",
  Finance: "indigo",
  Government: "indigo",
  Software: "indigo",
  Work: "blue",
  Family: "pink",
  Gifts: "pink",
  Pets: "amber",
  Salary: "green",
}

const CATEGORY_GLYPH: Record<string, GlyphName> = {
  Food: "food",
  Groceries: "groceries",
  Transport: "car",
  Vehicle: "car",
  Fuel: "fuel",
  Shopping: "bag",
  Bills: "bolt",
  Rent: "home",
  EMI: "bank",
  Finance: "bank",
  Government: "bank",
  "Home Services": "wrench",
  Entertainment: "play",
  Travel: "plane",
  Healthcare: "heart",
  Fitness: "dumbbell",
  "Personal Care": "sparkle",
  Education: "cap",
  Investment: "trend",
  Software: "code",
  Work: "laptop",
  Family: "people",
  Gifts: "gift",
  Pets: "paw",
  Salary: "income",
  Transfers: "transfer",
}

/**
 * The looks of categories people made themselves, by name. Cards only carry the
 * category's name, so the category list registers each one's icon and colour here.
 */
const ownLooks = new Map<string, { glyph?: GlyphName; tone?: Tone }>()

export function rememberCategoryLooks(categories: { name: string; glyph?: string | null; tone?: string | null }[]) {
  for (const category of categories) {
    if (!category.glyph && !category.tone) continue
    ownLooks.set(category.name, {
      glyph: category.glyph && isGlyphName(category.glyph) ? category.glyph : undefined,
      tone: category.tone && isTone(category.tone) ? category.tone : undefined,
    })
  }
}

export function forgetCategoryLook(name: string) {
  ownLooks.delete(name)
}

export function categoryTone(name?: string | null): Tone {
  if (!name) return "grey"
  return CATEGORY_TONE[name] ?? ownLooks.get(name)?.tone ?? "grey"
}

export function categoryGlyph(name?: string | null): GlyphName {
  if (!name) return "card"
  return CATEGORY_GLYPH[name] ?? ownLooks.get(name)?.glyph ?? "card"
}

/** Income and transfers by type; spending by its category. */
export function transactionTone(type: TransactionType, category?: string | null): Tone {
  if (type === "INCOME") return "green"
  if (type === "TRANSFER") return "transfer"
  return categoryTone(category)
}

export function transactionGlyph(type: TransactionType, category?: string | null): GlyphName {
  if (type === "INCOME") return "income"
  if (type === "TRANSFER") return "transfer"
  return categoryGlyph(category)
}
