import { createHash, randomBytes, timingSafeEqual } from "node:crypto"

const DEFAULT_TTL_MS = 10 * 60 * 1000

export class OAuthStateService {
  private readonly issued = new Map<string, number>()

  constructor(private readonly ttlMs = DEFAULT_TTL_MS) {}

  createState(): string {
    const state = randomBytes(32).toString("base64url")
    this.issued.set(hashState(state), Date.now() + this.ttlMs)
    return state
  }

  validateState(cookieState: string | undefined, returnedState: string | undefined): boolean {
    if (!cookieState || !returnedState || !safeEqual(cookieState, returnedState)) {
      return false
    }

    const key = hashState(cookieState)
    const expiresAt = this.issued.get(key)
    this.issued.delete(key)

    return typeof expiresAt === "number" && expiresAt > Date.now()
  }
}

function hashState(state: string): string {
  return createHash("sha256").update(state).digest("hex")
}

function safeEqual(left: string, right: string): boolean {
  return timingSafeEqual(createHash("sha256").update(left).digest(), createHash("sha256").update(right).digest())
}
