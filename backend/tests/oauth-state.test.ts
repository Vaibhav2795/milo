import { describe, expect, it } from "vitest"

import { OAuthStateService } from "../src/modules/auth/oauth-state.js"

describe("OAuth state", () => {
  it("creates unpredictable states that validate once", () => {
    const service = new OAuthStateService(60_000)
    const first = service.createState()
    const second = service.createState()

    expect(first).not.toBe(second)
    expect(first.length).toBeGreaterThan(20)
    expect(service.validateState(first, first)).toBe(true)
    expect(service.validateState(first, first)).toBe(false)
  })

  it("rejects a state that does not match and does not consume the original", () => {
    const service = new OAuthStateService(60_000)
    const state = service.createState()

    expect(service.validateState(state, "forged-state")).toBe(false)
    expect(service.validateState(undefined, state)).toBe(false)
    expect(service.validateState(state, state)).toBe(true)
  })

  it("rejects an expired state", () => {
    const service = new OAuthStateService(-1)
    const state = service.createState()

    expect(service.validateState(state, state)).toBe(false)
  })
})
