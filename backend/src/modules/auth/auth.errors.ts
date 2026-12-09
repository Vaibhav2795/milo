export class AuthValidationError extends Error {
  readonly statusCode = 400

  constructor() {
    super("Invalid request")
    this.name = "AuthValidationError"
  }
}

export class EmailAlreadyRegisteredError extends Error {
  readonly statusCode = 409

  constructor() {
    super("An account with this email already exists.")
    this.name = "EmailAlreadyRegisteredError"
  }
}

export class InvalidCredentialsError extends Error {
  readonly statusCode = 401

  constructor() {
    super("Invalid email or password.")
    this.name = "InvalidCredentialsError"
  }
}

export class GoogleSignInError extends Error {
  readonly statusCode = 401

  constructor() {
    super("Google sign-in could not be completed.")
    this.name = "GoogleSignInError"
  }
}

export class GoogleAccountExistsError extends Error {
  readonly statusCode = 409

  constructor() {
    super("An account with this email already exists. Sign in with your existing method.")
    this.name = "GoogleAccountExistsError"
  }
}

export class GoogleAuthUnavailableError extends Error {
  readonly statusCode = 503

  constructor() {
    super("Google sign-in is unavailable.")
    this.name = "GoogleAuthUnavailableError"
  }
}
