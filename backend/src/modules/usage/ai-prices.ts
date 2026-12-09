/**
 * What each model costs, in US dollars, so every AI call can be priced as it
 * happens. Token prices are per million tokens; speech is per minute of audio.
 *
 * These are list prices checked on 2026-12-08. Your provider's bill is the
 * truth: when it differs, override with AI_PRICES in the environment, e.g.
 *   AI_PRICES='{"glm-5.3-flash":{"input":0.15,"output":0.5}}'
 * A model with no price is still recorded (tokens and all), with no cost, and
 * the admin page lists it so you can add one.
 */
export type ModelPrice = { input?: number; output?: number; perMinute?: number }

const LIST_PRICES: Record<string, ModelPrice> = {
  // Isoquant serves Z.ai's GLM; Z.ai's own list price.
  "glm-5.3-flash": { input: 0.15, output: 0.5 },
  "gemini-3.1-flash-lite": { input: 0.25, output: 1.5 },
  "gpt-4o-mini": { input: 0.15, output: 0.6 },
  "deepseek-chat": { input: 0.27, output: 1.1 },
  // Speech to text, per minute of audio.
  "whisper-large-v3-turbo": { perMinute: 0.000667 },
  "gpt-4o-mini-transcribe": { perMinute: 0.003 },
}

/** Local models (Ollama) cost nothing to call. */
const FREE_PROVIDERS = new Set(["ollama"])

export function priceTable(overrides: string | undefined = process.env.AI_PRICES): Record<string, ModelPrice> {
  if (!overrides?.trim()) return LIST_PRICES
  try {
    const parsed = JSON.parse(overrides) as Record<string, ModelPrice>
    return { ...LIST_PRICES, ...parsed }
  } catch {
    console.error("[usage] AI_PRICES isn't valid JSON; using list prices.")
    return LIST_PRICES
  }
}

export type CallSize = { provider: string; model: string; inputTokens: number; outputTokens: number; audioSeconds?: number | null }

/** The call's cost in dollars, or null when its model has no price. */
export function costOf(call: CallSize, prices: Record<string, ModelPrice> = priceTable()): number | null {
  if (FREE_PROVIDERS.has(call.provider)) return 0
  const price = prices[call.model]
  if (!price) return null
  if (call.audioSeconds != null && price.perMinute !== undefined) return (call.audioSeconds / 60) * price.perMinute
  if (price.input === undefined && price.output === undefined) return null
  return (call.inputTokens * (price.input ?? 0) + call.outputTokens * (price.output ?? 0)) / 1_000_000
}
