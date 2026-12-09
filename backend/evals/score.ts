/**
 * Scoring for the understanding eval: did one LLM call turn a message into the
 * right action, with the right arguments? Pure functions, so they're tested
 * without calling any model.
 */

/**
 * What a case expects, by path into the model's answer ("transactions.0.amount").
 * - "word": equal, ignoring case (enums, languages).
 * - "~word": the answer contains it, ignoring case (names: "Swiggy Instamart" ~ "swiggy").
 * - number: numerically equal ("1,52,000" or "152000" both match 152000).
 * - boolean: equal. null: missing or null.
 * - an array: any one of these.
 * - { startsWith }: a date in that month ("2027-06").
 */
export type Expected = string | number | boolean | null | { startsWith: string } | Expected[]

export type EvalCase = {
  id: string
  message: string
  /** The action this case tests, for the per-action breakdown ("add transaction"). */
  action: string
  expect: Record<string, Expected>
}

export type FieldResult = { path: string; expected: Expected; actual: unknown; ok: boolean }

export type CaseResult = {
  id: string
  message: string
  action: string
  /** The model answered with something that parses as an action at all. */
  parsed: boolean
  /** kind and about were right: the right tool was picked. */
  toolOk: boolean
  /** Every expected field was right. */
  pass: boolean
  fields: FieldResult[]
  latencyMs: number
  inputTokens: number
  outputTokens: number
  costUsd: number | null
}

export function valueAt(value: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((current, key) => {
    if (current === null || current === undefined) return undefined
    if (Array.isArray(current) && key === "length") return current.length
    return (current as Record<string, unknown>)[key]
  }, value)
}

export function matches(expected: Expected, actual: unknown): boolean {
  if (Array.isArray(expected)) return expected.some((option) => matches(option, actual))
  if (expected === null) return actual === null || actual === undefined
  if (typeof expected === "boolean") return actual === expected
  if (typeof expected === "number") {
    const number = typeof actual === "number" ? actual : Number(String(actual ?? "").replace(/[,\s₹]/g, ""))
    return Number.isFinite(number) && Math.abs(number - expected) < 0.005
  }
  if (typeof expected === "object") return typeof actual === "string" && actual.startsWith(expected.startsWith)
  if (typeof actual !== "string" && typeof actual !== "number") return false
  const text = String(actual).toLowerCase()
  return expected.startsWith("~") ? text.includes(expected.slice(1).toLowerCase()) : text === expected.toLowerCase()
}

/** Scores one answer. `answer` is the parsed understanding, or null when it didn't parse. */
export function scoreCase(
  testCase: EvalCase,
  answer: unknown,
  measured: Pick<CaseResult, "latencyMs" | "inputTokens" | "outputTokens" | "costUsd">,
): CaseResult {
  const fields = Object.entries(testCase.expect).map(([path, expected]) => {
    const actual = answer === null ? undefined : valueAt(answer, path)
    return { path, expected, actual, ok: answer !== null && matches(expected, actual) }
  })
  const tool = fields.filter((field) => field.path === "kind" || field.path === "about")
  return {
    id: testCase.id,
    message: testCase.message,
    action: testCase.action,
    parsed: answer !== null,
    toolOk: answer !== null && tool.every((field) => field.ok),
    pass: answer !== null && fields.every((field) => field.ok),
    fields,
    ...measured,
  }
}

/** The nearest-rank percentile: p95 of 40 calls is the 38th fastest. */
export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const rank = Math.ceil((p / 100) * sorted.length)
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1]!
}

export type Summary = {
  cases: number
  /** Every expected field right. */
  accuracy: number
  /** The right action picked (kind and about), whatever the arguments. */
  toolAccuracy: number
  /** Answers that parsed into an action at all. */
  parseRate: number
  latencyMs: { p50: number; p95: number; max: number; mean: number }
  tokens: { input: number; output: number }
  /** Null when the model has no price in the table. */
  costUsd: { run: number | null; perCall: number | null }
  byAction: { action: string; cases: number; passed: number }[]
}

export function summarize(results: CaseResult[]): Summary {
  const share = (count: number) => (results.length === 0 ? 0 : count / results.length)
  const latencies = results.map((result) => result.latencyMs)
  const priced = results.every((result) => result.costUsd !== null)
  const run = priced ? results.reduce((total, result) => total + (result.costUsd ?? 0), 0) : null

  const actions = new Map<string, { cases: number; passed: number }>()
  for (const result of results) {
    const entry = actions.get(result.action) ?? { cases: 0, passed: 0 }
    entry.cases += 1
    if (result.pass) entry.passed += 1
    actions.set(result.action, entry)
  }

  return {
    cases: results.length,
    accuracy: share(results.filter((result) => result.pass).length),
    toolAccuracy: share(results.filter((result) => result.toolOk).length),
    parseRate: share(results.filter((result) => result.parsed).length),
    latencyMs: {
      p50: percentile(latencies, 50),
      p95: percentile(latencies, 95),
      max: latencies.length ? Math.max(...latencies) : 0,
      mean: latencies.length ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0,
    },
    tokens: {
      input: results.reduce((total, result) => total + result.inputTokens, 0),
      output: results.reduce((total, result) => total + result.outputTokens, 0),
    },
    costUsd: { run, perCall: run === null || results.length === 0 ? null : run / results.length },
    byAction: [...actions.entries()].map(([action, counts]) => ({ action, ...counts })).sort((a, b) => a.action.localeCompare(b.action)),
  }
}

/** The report as Markdown: the summary, the per-action table, then every failure with what was wrong. */
export function toMarkdown(summary: Summary, results: CaseResult[], meta: { model: string; provider: string; startedAt: string }): string {
  const pct = (value: number) => `${(value * 100).toFixed(1)}%`
  const ms = (value: number) => `${Math.round(value)} ms`
  const usd = (value: number | null) => (value === null ? "n/a (no price)" : `$${value.toFixed(value < 0.01 ? 6 : 4)}`)
  const lines = [
    `# Understanding eval · ${meta.provider} / ${meta.model}`,
    "",
    `Run ${meta.startedAt} · ${summary.cases} cases`,
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Accuracy (every field right) | ${pct(summary.accuracy)} |`,
    `| Tool-call accuracy (right action) | ${pct(summary.toolAccuracy)} |`,
    `| Parsed into an action | ${pct(summary.parseRate)} |`,
    `| Latency p50 / p95 / max | ${ms(summary.latencyMs.p50)} / ${ms(summary.latencyMs.p95)} / ${ms(summary.latencyMs.max)} |`,
    `| Tokens in / out | ${summary.tokens.input} / ${summary.tokens.output} |`,
    `| Cost per run / per call | ${usd(summary.costUsd.run)} / ${usd(summary.costUsd.perCall)} |`,
    "",
    "| Action | Passed |",
    "| --- | --- |",
    ...summary.byAction.map((row) => `| ${row.action} | ${row.passed}/${row.cases} |`),
  ]
  const failures = results.filter((result) => !result.pass)
  if (failures.length > 0) {
    lines.push("", "## Failures", "")
    for (const failure of failures) {
      lines.push(`- **${failure.id}** “${failure.message}”${failure.parsed ? "" : " (didn't parse)"}`)
      for (const field of failure.fields.filter((item) => !item.ok)) {
        lines.push(`  - \`${field.path}\`: expected ${JSON.stringify(field.expected)}, got ${JSON.stringify(field.actual)}`)
      }
    }
  }
  return lines.join("\n") + "\n"
}
