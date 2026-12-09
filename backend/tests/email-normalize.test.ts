import { describe, expect, it } from "vitest"

import { normalizeEmail } from "../src/modules/auth/email.js"

describe("normalizeEmail", () => {
  it("trims whitespace and lowercases the address", () => {
    expect(normalizeEmail(" Vaibhav@Example.COM ")).toBe("vaibhav@example.com")
  })

  it("leaves gmail dots and plus aliases in place", () => {
    expect(normalizeEmail("Vaibhav.Sinha+milo@Gmail.com")).toBe("vaibhav.sinha+milo@gmail.com")
  })
})
