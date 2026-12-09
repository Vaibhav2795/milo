import { describe, expect, it, vi } from "vitest"

import { createAIProvider } from "../src/modules/ai/ai.factory.js"
import type { ChatFetch } from "../src/modules/ai/chat-completions.js"
import { DeepSeekProvider } from "../src/modules/ai/providers/deepseek.provider.js"
import { GeminiProvider } from "../src/modules/ai/providers/gemini.provider.js"
import { OllamaProvider } from "../src/modules/ai/providers/ollama.provider.js"
import { IsoquantProvider } from "../src/modules/ai/providers/isoquant.provider.js"
import { OpenAIProvider } from "../src/modules/ai/providers/openai.provider.js"

function mockFetch(content: string, status = 200) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    if (!url.endsWith("/chat/completions") || !init?.body) {
      throw new Error("unexpected chat completions request")
    }

    return new Response(
      JSON.stringify({
        choices: [{ message: { content } }],
      }),
      { status },
    )
  }) satisfies ChatFetch
}

const request = {
  system: "Return JSON.",
  user: "spent 450 on Swiggy",
}

describe("AI providers", () => {
  it("calls the OpenAI chat completions API", async () => {
    const fetchImpl = mockFetch("{\"intent\":\"GET_TRANSACTIONS\"}")

    const provider = new OpenAIProvider("sk-test-openai", "gpt-4o-mini", fetchImpl)

    await expect(provider.complete(request)).resolves.toBe(
      "{\"intent\":\"GET_TRANSACTIONS\"}",
    )

    expect(fetchImpl).toHaveBeenCalledWith(
      "https://api.openai.com/v1/chat/completions",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer sk-test-openai",
        }),
      }),
    )

    const body = JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body))
    expect(body.model).toBe("gpt-4o-mini")
    expect(body.messages).toEqual([
      { role: "system", content: "Return JSON." },
      { role: "user", content: "spent 450 on Swiggy" },
    ])
  })

  it("calls the Isoquant chat completions API", async () => {
    const fetchImpl = mockFetch("{\"intent\":\"GET_TRANSACTIONS\"}")

    const provider = new IsoquantProvider("sk-test-isoquant", "glm-5.3-flash", fetchImpl)

    await expect(provider.complete(request)).resolves.toBe(
      "{\"intent\":\"GET_TRANSACTIONS\"}",
    )

    expect(fetchImpl).toHaveBeenCalledWith(
      "https://api.isoquant.ai/v1/chat/completions",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer sk-test-isoquant",
          "Isoquant-ZDR": "required",
        }),
      }),
    )

    const body = JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body))
    expect(body.model).toBe("glm-5.3-flash")
    expect(body.max_tokens).toBe(4096)
    expect(body.reasoning_effort).toBe("low")
    expect(body.response_format).toEqual({ type: "json_object" })
    expect(body.messages).toEqual([
      { role: "system", content: "Return JSON." },
      { role: "user", content: "spent 450 on Swiggy" },
    ])
  })

  it("calls the Ollama chat API and returns only the message text", async () => {
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      if (!url.endsWith("/api/chat") || !init?.body) {
        throw new Error("unexpected ollama request")
      }

      return new Response(
        JSON.stringify({
          model: "llama3.2",
          message: {
            role: "assistant",
            content: "{\"intent\":\"UNKNOWN\"}",
          },
          done: true,
        }),
        { status: 200 },
      )
    }) satisfies ChatFetch

    const provider = new OllamaProvider(
      "http://localhost:11434",
      "llama3.2",
      fetchImpl,
    )

    await expect(provider.complete(request)).resolves.toBe(
      "{\"intent\":\"UNKNOWN\"}",
    )

    expect(fetchImpl).toHaveBeenCalledWith(
      "http://localhost:11434/api/chat",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
        }),
      }),
    )

    const body = JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body))
    expect(body.model).toBe("llama3.2")
    expect(body.stream).toBe(false)
    expect(body.format).toBe("json")
    expect(body.options).toEqual({ temperature: 0 })
    expect(body.messages).toEqual([
      { role: "system", content: "Return JSON." },
      { role: "user", content: "spent 450 on Swiggy" },
    ])
  })

  it("retries Ollama once when the first request times out", async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(
        new DOMException("The operation was aborted due to timeout", "TimeoutError"),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: { content: "{\"intent\":\"GET_INSIGHTS\",\"language\":\"ENGLISH\"}" },
          }),
          { status: 200 },
        ),
      ) satisfies ChatFetch

    const provider = new OllamaProvider("http://localhost:11434", "llama3.2", fetchImpl)

    await expect(provider.complete(request)).resolves.toBe(
      "{\"intent\":\"GET_INSIGHTS\",\"language\":\"ENGLISH\"}",
    )
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it("calls the DeepSeek chat completions API", async () => {
    const fetchImpl = mockFetch("{\"intent\":\"UNKNOWN\"}")

    const provider = new DeepSeekProvider("sk-test-deepseek", "deepseek-chat", fetchImpl)

    await provider.complete(request)

    expect(fetchImpl).toHaveBeenCalledWith(
      "https://api.deepseek.com/chat/completions",
      expect.objectContaining({
        method: "POST",
      }),
    )
  })

  it("does not include the API key in provider errors", async () => {
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      if (!url || !init) {
        throw new Error("unexpected chat completions request")
      }

      return new Response("nope", { status: 401 })
    })
    const provider = new OpenAIProvider("sk-super-secret", "gpt-4o-mini", fetchImpl)

    await expect(provider.complete(request)).rejects.toThrow(/401/)
    await expect(provider.complete(request)).rejects.not.toThrow(/sk-super-secret/)
  })

  it("selects a provider from configuration and stays unset without a key", () => {
    const models = {
      OPENAI_MODEL: "gpt-4o-mini",
      DEEPSEEK_MODEL: "deepseek-chat",
      GEMINI_MODEL: "gemini-2.5-flash-lite",
      ISOQUANT_MODEL: "glm-5.3-flash",
    }

    expect(
      createAIProvider({
        AI_PROVIDER: "openai",
        OPENAI_API_KEY: "sk-test",
        ...models,
      }),
    ).toBeInstanceOf(OpenAIProvider)

    expect(
      createAIProvider({
        AI_PROVIDER: "deepseek",
        DEEPSEEK_API_KEY: "sk-test",
        ...models,
      }),
    ).toBeInstanceOf(DeepSeekProvider)

    expect(
      createAIProvider({
        AI_PROVIDER: "gemini",
        GEMINI_API_KEY: "test-gemini-key",
        ...models,
      }),
    ).toBeInstanceOf(GeminiProvider)

    expect(
      createAIProvider({
        AI_PROVIDER: "isoquant",
        ISOQUANT_API_KEY: "sk-test",
        ...models,
      }),
    ).toBeInstanceOf(IsoquantProvider)

    expect(
      createAIProvider({
        AI_PROVIDER: "ollama",
        OLLAMA_BASE_URL: "http://localhost:11434",
        OLLAMA_MODEL: "llama3.2",
        ...models,
      }),
    ).toBeInstanceOf(OllamaProvider)

    expect(createAIProvider(models)).toBeNull()
  })

  it("logs a configuration error when the selected provider has no key", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})

    expect(
      createAIProvider({
        AI_PROVIDER: "gemini",
        OPENAI_MODEL: "gpt-4o-mini",
        DEEPSEEK_MODEL: "deepseek-chat",
        GEMINI_MODEL: "gemini-2.5-flash-lite",
        ISOQUANT_MODEL: "glm-5.3-flash",
      }),
    ).toBeNull()

    expect(error).toHaveBeenCalledWith(
      expect.stringContaining("GEMINI_API_KEY is missing"),
    )
    expect(error.mock.calls.flat().join(" ")).not.toMatch(/AIza|AQ\./)

    error.mockRestore()
  })
})
