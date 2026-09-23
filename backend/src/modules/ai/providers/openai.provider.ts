import type { AICompletionRequest, AIProvider } from "../ai.provider.js"
import { completeChat, type ChatFetch } from "../chat-completions.js"

export class OpenAIProvider implements AIProvider {
  readonly name = "openai"

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly fetchImpl?: ChatFetch,
  ) {}

  complete(request: AICompletionRequest): Promise<string> {
    return completeChat(
      {
        name: this.name,
        baseUrl: "https://api.openai.com/v1",
        apiKey: this.apiKey,
        model: this.model,
        fetchImpl: this.fetchImpl,
      },
      request,
    )
  }
}
