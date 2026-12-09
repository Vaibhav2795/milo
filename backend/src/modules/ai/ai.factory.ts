import { env } from "../../../config/env.js"

import { AIParser } from "./ai.parser.js"
import type { AIProvider } from "./ai.provider.js"
import { AIService } from "./ai.service.js"
import { DeepSeekProvider } from "./providers/deepseek.provider.js"
import { GeminiProvider } from "./providers/gemini.provider.js"
import { IsoquantProvider } from "./providers/isoquant.provider.js"
import { OllamaProvider } from "./providers/ollama.provider.js"
import { OpenAIProvider } from "./providers/openai.provider.js"

export interface AIProviderConfig {
  AI_PROVIDER?: "openai" | "deepseek" | "gemini" | "ollama" | "isoquant"
  OPENAI_API_KEY?: string
  OPENAI_MODEL: string
  DEEPSEEK_API_KEY?: string
  DEEPSEEK_MODEL: string
  GEMINI_API_KEY?: string
  GEMINI_MODEL: string
  ISOQUANT_API_KEY?: string
  ISOQUANT_MODEL: string
  OLLAMA_BASE_URL?: string
  OLLAMA_MODEL?: string
}

export function createAIProvider(config: AIProviderConfig): AIProvider | null {
  if (config.AI_PROVIDER === "openai") {
    if (!config.OPENAI_API_KEY) {
      return missingKey("openai", "OPENAI_API_KEY")
    }

    return new OpenAIProvider(config.OPENAI_API_KEY, config.OPENAI_MODEL)
  }

  if (config.AI_PROVIDER === "deepseek") {
    if (!config.DEEPSEEK_API_KEY) {
      return missingKey("deepseek", "DEEPSEEK_API_KEY")
    }

    return new DeepSeekProvider(config.DEEPSEEK_API_KEY, config.DEEPSEEK_MODEL)
  }

  if (config.AI_PROVIDER === "gemini") {
    if (!config.GEMINI_API_KEY) {
      return missingKey("gemini", "GEMINI_API_KEY")
    }

    return new GeminiProvider(config.GEMINI_API_KEY, config.GEMINI_MODEL)
  }

  if (config.AI_PROVIDER === "isoquant") {
    if (!config.ISOQUANT_API_KEY) {
      return missingKey("isoquant", "ISOQUANT_API_KEY")
    }

    return new IsoquantProvider(config.ISOQUANT_API_KEY, config.ISOQUANT_MODEL)
  }

  if (config.AI_PROVIDER === "ollama") {
    if (!config.OLLAMA_MODEL) {
      return missingKey("ollama", "OLLAMA_MODEL")
    }

    return new OllamaProvider(
      config.OLLAMA_BASE_URL ?? "http://localhost:11434",
      config.OLLAMA_MODEL,
    )
  }

  return null
}

function missingKey(provider: string, keyName: string): null {
  console.error(
    `AI provider ${provider} is selected, but ${keyName} is missing. Free-form messages will use the existing fallback.`,
  )

  return null
}

export function createAIParser(): AIParser {
  const provider = createAIProvider(env)

  if (!provider) {
    return new AIParser(null)
  }

  return new AIParser(new AIService(provider))
}
