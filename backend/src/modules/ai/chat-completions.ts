import type { AICompletionRequest } from "./ai.provider.js"

export type ChatFetch = (
  input: string,
  init?: RequestInit,
) => Promise<Response>

interface ChatCompletionsConfig {
  name: string
  baseUrl: string
  apiKey: string
  model: string
  fetchImpl?: ChatFetch
}

export async function completeChat(
  config: ChatCompletionsConfig,
  request: AICompletionRequest,
): Promise<string> {
  const fetchImpl = config.fetchImpl ?? fetch

  const response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: request.system },
        { role: "user", content: request.user },
      ],
    }),
    signal: AbortSignal.timeout(20_000),
  })

  if (!response.ok) {
    throw new Error(`${config.name} request failed with status ${response.status}`)
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>
  }

  const content = data.choices?.[0]?.message?.content

  if (!content) {
    throw new Error(`${config.name} returned an empty response`)
  }

  return content
}
