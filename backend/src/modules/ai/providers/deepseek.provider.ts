import type { AICompletionRequest, AIProvider } from "../ai.provider.js"
import { completeChat, type ChatFetch } from "../chat-completions.js"

export class DeepSeekProvider implements AIProvider {
  readonly name = "deepseek"

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly fetchImpl?: ChatFetch,
  ) {}

  complete(request: AICompletionRequest): Promise<string> {
    return completeChat(
      {
        name: this.name,
        baseUrl: "https://api.deepseek.com",
        apiKey: this.apiKey,
        model: this.model,
        fetchImpl: this.fetchImpl,
      },
      request,
    )
  }
}
