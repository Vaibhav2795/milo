import type { GoalStatus } from "../../generated/prisma/client.js"
import type {
  CreateGoalInput,
  NormalizedCreateGoal,
  NormalizedUpdateGoal,
  UpdateGoalInput,
} from "./goal.types.js"

const AMOUNT = /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/
const STATUSES = new Set<GoalStatus>(["ACTIVE", "COMPLETED", "ARCHIVED"])

export class GoalValidationError extends Error {
  readonly statusCode = 400

  constructor(message: string) {
    super(message)
    this.name = "GoalValidationError"
  }
}

export function normalizeCreateGoal(input: CreateGoalInput): NormalizedCreateGoal {
  return {
    userId: input.userId,
    name: normalizeName(input.name, true),
    targetAmount: normalizeAmount(input.targetAmount, true),
    currency: normalizeCurrency(input.currency),
    targetDate: normalizeTargetDate(input.targetDate),
    status: normalizeStatus(input.status) ?? "ACTIVE",
  }
}

export function normalizeUpdateGoal(input: UpdateGoalInput): NormalizedUpdateGoal {
  return {
    ...(input.name !== undefined && { name: normalizeName(input.name, true) }),
    ...(input.targetAmount !== undefined && {
      targetAmount: normalizeAmount(input.targetAmount, true),
    }),
    ...(input.currency !== undefined && { currency: normalizeCurrency(input.currency) }),
    ...(input.targetDate !== undefined && {
      targetDate: normalizeTargetDate(input.targetDate),
    }),
    ...(input.status !== undefined && { status: requireStatus(input.status) }),
  }
}

function normalizeName(value: string, required: boolean): string {
  const name = value.trim()

  if (required && name.length < 1) {
    throw new GoalValidationError("Name is required")
  }

  if (name.length > 100) {
    throw new GoalValidationError("Name must be 100 characters or fewer")
  }

  return name
}

function normalizeAmount(value: string | number, required: boolean): string {
  const text = typeof value === "number" ? numberToAmount(value) : value.trim()

  if (!required && text.length === 0) {
    throw new GoalValidationError("Invalid target amount")
  }

  if (text.startsWith("-")) {
    throw new GoalValidationError("Target amount must be greater than zero")
  }

  if (!AMOUNT.test(text) || text === "0" || text === "0.0" || text === "0.00") {
    throw new GoalValidationError("Invalid target amount")
  }

  const [whole = "", fraction = ""] = text.split(".")

  return `${whole}.${fraction.padEnd(2, "0")}`
}

function numberToAmount(value: number): string {
  if (!Number.isFinite(value)) {
    throw new GoalValidationError("Invalid target amount")
  }

  const text = Object.is(value, -0) ? "0" : value.toString()

  if (/e/i.test(text)) {
    throw new GoalValidationError("Invalid target amount")
  }

  return text
}

function normalizeCurrency(value: string | undefined): string {
  const currency = (value ?? "INR").trim().toUpperCase()

  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new GoalValidationError("Currency must be a 3-letter code")
  }

  return currency
}

function normalizeTargetDate(value: Date | null | undefined): Date | null {
  if (value == null) {
    return null
  }

  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new GoalValidationError("Invalid target date")
  }

  return value
}

function normalizeStatus(value: GoalStatus | undefined): GoalStatus | undefined {
  if (value === undefined) {
    return undefined
  }

  return requireStatus(value)
}

function requireStatus(value: GoalStatus): GoalStatus {
  if (!STATUSES.has(value)) {
    throw new GoalValidationError("Invalid status")
  }

  return value
}
