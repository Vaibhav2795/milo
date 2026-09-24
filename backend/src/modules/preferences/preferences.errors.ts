export class PreferencesUserNotFoundError extends Error {
  readonly statusCode = 404

  constructor() {
    super("User not found")
    this.name = "PreferencesUserNotFoundError"
  }
}
