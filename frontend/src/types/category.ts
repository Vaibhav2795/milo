export type Category = {
  id: string
  name: string
  slug: string
  icon: string | null
  /** For one the user made: the icon and colour Milo picked from its name. */
  glyph?: string | null
  tone?: string | null
  /** The user made it; built-in ones are false. */
  custom?: boolean
}

export type CategoryUsage = { transactions: number; budgets: number; rules: number }
