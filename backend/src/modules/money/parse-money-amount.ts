import { Prisma } from "../../generated/prisma/client.js"

const MULTIPLIERS: Array<{ pattern: RegExp; zeros: number }> = [
  { pattern: /(\d+(?:\.\d+)?)\s*(?:lakhs?|lacs?|लाख)(?:\s*(?:रुपये|का))?/iu, zeros: 5 },
  { pattern: /(\d+(?:\.\d+)?)\s*thousands?\b/i, zeros: 3 },
  { pattern: /(\d+(?:\.\d+)?)\s*k\b/i, zeros: 3 },
  { pattern: /(\d+(?:\.\d+)?)\s*l\b/i, zeros: 5 },
]

export function parseMoneyAmount(input: string | number): string | null {
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input < 0 || !Number.isInteger(input)) return null
    return String(input)
  }

  const text = input.trim()
  if (!text) return null

  for (const { pattern, zeros } of MULTIPLIERS) {
    const match = text.match(pattern)
    if (match?.[1]) return scale(match[1], zeros)
  }

  const plain = text.match(/₹?\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?/)
  if (!plain?.[1]) return null

  const whole = plain[1].replace(/,/g, "").replace(/^0+(?=\d)/, "")
  const fraction = plain[2]
  return fraction ? `${whole}.${fraction}` : whole
}

function scale(value: string, zeros: number): string {
  const factor = `1${"0".repeat(zeros)}`
  return new Prisma.Decimal(value).mul(factor).toFixed(0)
}
