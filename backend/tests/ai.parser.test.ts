import { describe, expect, it, vi } from "vitest"

import { AIParser } from "../src/modules/ai/ai.parser.js"
import { AIService } from "../src/modules/ai/ai.service.js"
import type { AIProvider } from "../src/modules/ai/ai.provider.js"

describe("AIParser", () => {
  it("is disabled and returns UNKNOWN when no provider is configured", async () => {
    const parser = new AIParser(null)

    expect(parser.enabled).toBe(false)
    await expect(parser.parse("show my recent transactions")).resolves.toEqual({
      intent: "UNKNOWN",
    })
  })

  it("returns UNKNOWN when the provider fails", async () => {
    const provider: AIProvider = {
      name: "fake",
      complete: vi.fn(async () => {
        throw new Error("openai request failed with status 500")
      }),
    }
    const parser = new AIParser(new AIService(provider))

    expect(parser.enabled).toBe(true)
    await expect(parser.parse("sent 10k to mom")).resolves.toEqual({
      intent: "UNKNOWN",
    })
  })
})
