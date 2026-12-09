import { describe, expect, it } from "vitest"

import { authCredentialsSchema } from "../src/modules/auth/auth.schemas.js"

describe("auth credential validation", () => {
  it("normalizes the email and leaves the password unchanged", () => {
    const parsed = authCredentialsSchema.parse({
      email: " Vaibhav@Example.COM ",
      password: "  horse-battery ",
    })

    expect(parsed.email).toBe("vaibhav@example.com")
    expect(parsed.password).toBe("  horse-battery ")
  })
})
