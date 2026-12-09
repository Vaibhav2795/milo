/**
 * The understanding eval: sends every case to the real model through the same
 * Understander the app uses (one call per message), then reports tool-call
 * accuracy, latency (p50/p95) and cost per run.
 *
 *   npm run eval                       all cases once
 *   npm run eval -- --repeat 3         each case 3 times (steadier latency)
 *   npm run eval -- --case add-hindi   one case (repeatable: --case a --case b)
 *   npm run eval -- --min 0.9          exit 1 below 90% accuracy (for CI)
 *   npm run eval -- --concurrency 2    parallel calls (default 4)
 *
 * Uses AI_PROVIDER and its key from the environment, like the server.
 * Reports go to evals/results/ as JSON and Markdown.
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { performance } from "node:perf_hooks"

import { env } from "../config/env.js"
import { createAIProvider } from "../src/modules/ai/ai.factory.js"
import { Understander } from "../src/modules/assistant/understand.js"
import { setAiUsageSink, withAiContext, type AiUsageEntry } from "../src/modules/usage/ai-usage.js"
import { CASES, TODAY } from "./cases.js"
import { scoreCase, summarize, toMarkdown, type CaseResult, type EvalCase } from "./score.js"

type Options = { repeat: number; concurrency: number; min: number | null; only: string[] }

function readOptions(argv: string[]): Options {
  const options: Options = { repeat: 1, concurrency: 4, min: null, only: [] }
  for (let i = 0; i < argv.length; i++) {
    const value = argv[i + 1]
    switch (argv[i]) {
      case "--repeat":
        options.repeat = Math.max(1, Number(value) || 1)
        i++
        break
      case "--concurrency":
        options.concurrency = Math.max(1, Number(value) || 1)
        i++
        break
      case "--min":
        options.min = Number(value)
        i++
        break
      case "--case":
        if (value) options.only.push(value)
        i++
        break
    }
  }
  return options
}

async function main() {
  const options = readOptions(process.argv.slice(2))
  const provider = createAIProvider(env)
  if (!provider) {
    console.error("No AI provider: set AI_PROVIDER and its API key (see .env.example).")
    process.exit(1)
  }
  const understander = new Understander(provider)

  const cases = options.only.length ? CASES.filter((item) => options.only.includes(item.id)) : CASES
  if (cases.length === 0) {
    console.error(`No case matches ${options.only.join(", ")}.`)
    process.exit(1)
  }

  // Every call reports its tokens; each run is tagged so they land on its case.
  const usage = new Map<string, AiUsageEntry[]>()
  setAiUsageSink(async (entry) => {
    const key = entry.userId ?? "untagged"
    usage.set(key, [...(usage.get(key) ?? []), entry])
  })

  const runs: { testCase: EvalCase; tag: string }[] = []
  for (let round = 0; round < options.repeat; round++) {
    for (const testCase of cases) runs.push({ testCase, tag: `${testCase.id}#${round}` })
  }

  const startedAt = new Date().toISOString()
  console.log(`Running ${runs.length} calls against ${provider.name} (concurrency ${options.concurrency})…`)

  const results: CaseResult[] = []
  let next = 0
  let done = 0
  async function worker() {
    while (next < runs.length) {
      const { testCase, tag } = runs[next++]!
      const started = performance.now()
      const answer = await withAiContext({ userId: tag, feature: "CHAT" }, () => understander.understand(testCase.message, TODAY))
      const latencyMs = performance.now() - started
      // The usage sink is fire-and-forget: give it a tick to land.
      await new Promise((resolve) => setImmediate(resolve))
      const calls = usage.get(tag) ?? []
      const costs = calls.map((call) => call.costUsd)
      results.push(
        scoreCase(testCase, answer, {
          latencyMs,
          inputTokens: calls.reduce((total, call) => total + call.inputTokens, 0),
          outputTokens: calls.reduce((total, call) => total + call.outputTokens, 0),
          costUsd: costs.length === 0 || costs.some((cost) => cost === null) ? null : costs.reduce<number>((a, b) => a + (b ?? 0), 0),
        }),
      )
      done++
      process.stdout.write(`\r${done}/${runs.length}`)
    }
  }
  await Promise.all(Array.from({ length: Math.min(options.concurrency, runs.length) }, worker))
  process.stdout.write("\n")

  results.sort((a, b) => a.id.localeCompare(b.id))
  const model = [...usage.values()].flat()[0]?.model ?? "unknown"
  const summary = summarize(results)
  const markdown = toMarkdown(summary, results, { model, provider: provider.name, startedAt })

  const dir = join(dirname(fileURLToPath(import.meta.url)), "results")
  mkdirSync(dir, { recursive: true })
  const stamp = startedAt.replace(/[:.]/g, "-")
  writeFileSync(join(dir, `eval-${stamp}.json`), JSON.stringify({ startedAt, provider: provider.name, model, options, summary, results }, null, 2))
  writeFileSync(join(dir, `eval-${stamp}.md`), markdown)

  console.log(`\n${markdown}`)
  console.log(`Reports: evals/results/eval-${stamp}.{json,md}`)

  if (options.min !== null && summary.accuracy < options.min) {
    console.error(`Accuracy ${(summary.accuracy * 100).toFixed(1)}% is below the minimum ${(options.min * 100).toFixed(1)}%.`)
    process.exit(1)
  }
}

void main()
