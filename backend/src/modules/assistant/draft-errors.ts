export type DraftStatus = "PROPOSED" | "CONFIRMED" | "DISCARDED" | "UNDONE"

export class DraftConflictError extends Error {
  constructor(readonly status: DraftStatus) {
    super(`Draft is already ${status.toLowerCase()}`)
  }
}

export class InvalidDraftError extends Error {}

export class DraftNotFoundError extends Error {
  constructor() {
    super("Draft not found")
  }
}

export class ChooseOneError extends Error {
  constructor() {
    super("Choose which one this applies to")
  }
}
