import { AsyncLocalStorage } from "node:async_hooks"

import { costOf } from "./ai-prices.js"

/**
 * Who an AI call is for, and why. Set around the work (a chat message, a
 * photo, a voice note) so the providers deep inside don't need to be told:
 * they report what each call used, and it's filed under this.
 */
export type AiFeature = "CHAT" | "PHOTO" | "VOICE" | "TELEGRAM"
type AiContext = { userId: string | null; feature: AiFeature }

const context = new AsyncLocalStorage<AiContext>()

export function withAiContext<T>(ctx: AiContext, work: () => Promise<T>): Promise<T> {
  return context.run(ctx, work)
}

export type AiCall = {
  provider: string
  model: string
  inputTokens?: number | null
  outputTokens?: number | null
  audioSeconds?: number | null
}

export type AiUsageEntry = Required<Pick<AiCall, "provider" | "model">> & {
  userId: string | null
  feature: AiFeature
  inputTokens: number
  outputTokens: number
  audioSeconds: number | null
  costUsd: number | null
}

type Sink = (entry: AiUsageEntry) => Promise<unknown>
let sink: Sink | null = null

/** Where usage goes: the database in the server, nowhere in tests. */
export function setAiUsageSink(next: Sink | null) {
  sink = next
}

/**
 * Called by the providers after every call that came back. Never throws and
 * never delays the reply: a lost usage row is better than a lost answer.
 */
export function reportAiUsage(call: AiCall): void {
  if (!sink) return
  const ctx = context.getStore()
  const size = {
    provider: call.provider,
    model: call.model,
    inputTokens: Math.max(0, Math.round(call.inputTokens ?? 0)),
    outputTokens: Math.max(0, Math.round(call.outputTokens ?? 0)),
    audioSeconds: call.audioSeconds ?? null,
  }
  const entry: AiUsageEntry = {
    ...size,
    userId: ctx?.userId ?? null,
    feature: ctx?.feature ?? "CHAT",
    costUsd: costOf(size),
  }
  void sink(entry).catch((error: unknown) => {
    console.error("[usage] couldn't record an AI call:", error instanceof Error ? error.message : error)
  })
}
