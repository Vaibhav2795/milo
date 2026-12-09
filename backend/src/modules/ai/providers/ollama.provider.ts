import { reportAiUsage } from "../../usage/ai-usage.js"
import type { AICompletionRequest, AIProvider } from "../ai.provider.js"
import type { ChatFetch } from "../chat-completions.js"

export class OllamaProvider implements AIProvider {
  readonly name = "ollama"

  constructor(
    private readonly baseUrl: string,
    private readonly model: string,
    private readonly fetchImpl?: ChatFetch,
  ) {}

  async complete(request: AICompletionRequest): Promise<string> {
    try {
      return await this.request(request)
    } catch (error) {
      if (!isTimeout(error)) {
        throw error
      }

      return this.request(request)
    }
  }

  private async request(request: AICompletionRequest): Promise<string> {
    const fetchImpl = this.fetchImpl ?? fetch
    const url = `${this.baseUrl.replace(/\/$/, "")}/api/chat`

    const response = await fetchImpl(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        stream: false,
        format: "json",
        options: { temperature: 0 },
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: request.user },
        ],
      }),
      signal: AbortSignal.timeout(45_000),
    })

    if (!response.ok) {
      throw new Error(`ollama request failed with status ${response.status}`)
    }

    const data = (await response.json()) as {
      message?: { content?: string | null }
      prompt_eval_count?: number
      eval_count?: number
    }
    reportAiUsage({ provider: this.name, model: this.model, inputTokens: data.prompt_eval_count, outputTokens: data.eval_count })
    const content = data.message?.content?.trim()

    if (!content) {
      throw new Error("ollama returned an empty response")
    }

    return content
  }
}

function isTimeout(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  const name = error instanceof Error ? error.name : ""

  return (
    name === "TimeoutError" ||
    name === "AbortError" ||
    message.includes("aborted due to timeout")
  )
}
