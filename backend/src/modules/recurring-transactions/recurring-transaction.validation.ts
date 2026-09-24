export const nextRunBeforeStartMessage =
  "nextRunDate must be on or after startDate"

export const endBeforeStartMessage = "endDate must be on or after startDate"

export const nextRunAfterEndMessage =
  "nextRunDate must be on or before endDate"

const scheduleMessages = [
  nextRunBeforeStartMessage,
  endBeforeStartMessage,
  nextRunAfterEndMessage,
]

export class RecurringScheduleError extends Error {
  readonly statusCode = 400

  constructor(message: string) {
    super(message)
    this.name = "RecurringScheduleError"
  }
}

export function recurringScheduleError(input: {
  startDate?: Date | null
  nextRunDate?: Date | null
  endDate?: Date | null
}): string | null {
  const { startDate, nextRunDate, endDate } = input

  if (startDate && nextRunDate && startDate.getTime() > nextRunDate.getTime()) {
    return nextRunBeforeStartMessage
  }

  if (endDate) {
    if (startDate && startDate.getTime() > endDate.getTime()) {
      return endBeforeStartMessage
    }

    if (nextRunDate && nextRunDate.getTime() > endDate.getTime()) {
      return nextRunAfterEndMessage
    }
  }

  return null
}

export function isRecurringScheduleMessage(message: string): boolean {
  return scheduleMessages.includes(message)
}
