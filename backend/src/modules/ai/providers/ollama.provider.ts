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
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: request.user },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
    })

    if (!response.ok) {
      throw new Error(`ollama request failed with status ${response.status}`)
    }

    const data = (await response.json()) as {
      message?: { content?: string | null }
    }
    const content = data.message?.content?.trim()

    if (!content) {
      throw new Error("ollama returned an empty response")
    }

    return content
  }
}
