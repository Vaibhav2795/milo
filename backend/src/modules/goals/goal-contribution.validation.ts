import type {
  CreateGoalContributionInput,
  NormalizedGoalContribution,
} from "./goal-contribution.types.js"

const AMOUNT = /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/

export class GoalContributionValidationError extends Error {
  readonly statusCode = 400

  constructor(message: string) {
    super(message)
    this.name = "GoalContributionValidationError"
  }
}

export function normalizeCreateContribution(
  input: CreateGoalContributionInput,
  now = new Date(),
): NormalizedGoalContribution {
  return {
    userId: input.userId,
    goalId: input.goalId,
    amount: normalizeAmount(input.amount),
    currency: normalizeCurrency(input.currency),
    contributionDate: normalizeDate(input.contributionDate, now),
    note: normalizeNote(input.note),
    transactionId: input.transactionId ?? null,
  }
}

function normalizeAmount(value: string | number): string {
  const text = typeof value === "number" ? numberToAmount(value) : value.trim()

  if (text.startsWith("-") || text === "0" || text === "0.0" || text === "0.00") {
    throw new GoalContributionValidationError("Contribution amount must be greater than zero")
  }

  if (!AMOUNT.test(text)) {
    throw new GoalContributionValidationError("Invalid contribution amount")
  }

  const [whole = "", fraction = ""] = text.split(".")

  return `${whole}.${fraction.padEnd(2, "0")}`
}

function numberToAmount(value: number): string {
  if (!Number.isFinite(value)) {
    throw new GoalContributionValidationError("Invalid contribution amount")
  }

  const text = Object.is(value, -0) ? "0" : value.toString()

  if (/e/i.test(text)) {
    throw new GoalContributionValidationError("Invalid contribution amount")
  }

  return text
}

function normalizeCurrency(value: string | undefined): string {
  const currency = (value ?? "INR").trim().toUpperCase()

  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new GoalContributionValidationError("Currency must be a 3-letter code")
  }

  return currency
}

function normalizeDate(value: Date | null | undefined, now: Date): Date {
  if (value == null) {
    return now
  }

  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new GoalContributionValidationError("Invalid contribution date")
  }

  return value
}

function normalizeNote(value: string | null | undefined): string | null {
  if (value == null) {
    return null
  }

  const note = value.trim()

  if (!note) {
    return null
  }

  if (note.length > 255) {
    throw new GoalContributionValidationError("Note must be 255 characters or fewer")
  }

  return note
}
