import type { AICompletionRequest, AIProvider } from "../ai.provider.js"
import { completeChat, type ChatFetch } from "../chat-completions.js"

export class IsoquantProvider implements AIProvider {
  readonly name = "isoquant"

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly fetchImpl?: ChatFetch,
  ) {}

  complete(request: AICompletionRequest): Promise<string> {
    return completeChat(
      {
        name: this.name,
        baseUrl: "https://api.isoquant.ai/v1",
        apiKey: this.apiKey,
        model: this.model,
        extraHeaders: { "Isoquant-ZDR": "required" },
        extraBody: {
          max_tokens: 4096,
          reasoning_effort: "low",
        },
        fetchImpl: this.fetchImpl,
      },
      request,
    )
  }
}
