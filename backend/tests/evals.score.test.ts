import { describe, expect, it } from "vitest"

import { CASES } from "../evals/cases.js"
import { matches, percentile, scoreCase, summarize, toMarkdown, valueAt, type EvalCase } from "../evals/score.js"

const measured = { latencyMs: 100, inputTokens: 1000, outputTokens: 50, costUsd: 0.000175 }

const salaryCase: EvalCase = {
  id: "add-income-salary",
  message: "add salary as 152000",
  action: "add transaction",
  expect: { kind: "add", about: "transaction", "transactions.0.type": "INCOME", "transactions.0.amount": 152000 },
}

describe("eval matching", () => {
  it("compares enums ignoring case, names by containment, and amounts as numbers", () => {
    expect(matches("INCOME", "income")).toBe(true)
    expect(matches("~swiggy", "Swiggy Instamart")).toBe(true)
    expect(matches("~swiggy", "Zomato")).toBe(false)
    expect(matches(152000, "1,52,000")).toBe(true)
    expect(matches(152000, "152000.00")).toBe(true)
    expect(matches(152000, "15200")).toBe(false)
  })

  it("supports any-of, missing values, booleans and month prefixes", () => {
    expect(matches(["add", "edit"], "edit")).toBe(true)
    expect(matches(null, undefined)).toBe(true)
    expect(matches(null, "x")).toBe(false)
    expect(matches(false, false)).toBe(true)
    expect(matches(false, null)).toBe(false)
    expect(matches({ startsWith: "2027-06" }, "2027-06-30")).toBe(true)
  })

  it("reads paths, including array lengths", () => {
    const answer = { transactions: [{ amount: "649" }, { amount: "199" }] }
    expect(valueAt(answer, "transactions.1.amount")).toBe("199")
    expect(valueAt(answer, "transactions.length")).toBe(2)
    expect(valueAt(answer, "budget.category")).toBeUndefined()
  })
})

describe("eval scoring", () => {
  it("passes a right answer, and tells the right tool from the right arguments", () => {
    const right = scoreCase(salaryCase, { kind: "add", about: "transaction", transactions: [{ type: "INCOME", amount: "152000" }] }, measured)
    expect(right).toMatchObject({ pass: true, toolOk: true, parsed: true })

    const wrongAmount = scoreCase(salaryCase, { kind: "add", about: "transaction", transactions: [{ type: "INCOME", amount: "15200" }] }, measured)
    expect(wrongAmount).toMatchObject({ pass: false, toolOk: true })

    const wrongTool = scoreCase(salaryCase, { kind: "add", about: "saving", saving: { amount: "152000" } }, measured)
    expect(wrongTool).toMatchObject({ pass: false, toolOk: false })
  })

  it("fails an answer that didn't parse", () => {
    expect(scoreCase(salaryCase, null, measured)).toMatchObject({ parsed: false, toolOk: false, pass: false })
  })

  it("takes the nearest-rank percentile", () => {
    const values = Array.from({ length: 40 }, (_, index) => (index + 1) * 10)
    expect(percentile(values, 95)).toBe(380)
    expect(percentile(values, 50)).toBe(200)
    expect(percentile([], 95)).toBe(0)
  })

  it("summarizes accuracy, latency and cost, and leaves cost out when a model has no price", () => {
    const pass = scoreCase(salaryCase, { kind: "add", about: "transaction", transactions: [{ type: "INCOME", amount: "152000" }] }, measured)
    const fail = scoreCase(salaryCase, null, { ...measured, latencyMs: 900 })
    const summary = summarize([pass, fail])
    expect(summary).toMatchObject({ cases: 2, accuracy: 0.5, toolAccuracy: 0.5, parseRate: 0.5 })
    expect(summary.latencyMs.p95).toBe(900)
    expect(summary.costUsd.run).toBeCloseTo(0.00035)
    expect(summary.byAction).toEqual([{ action: "add transaction", cases: 2, passed: 1 }])

    expect(summarize([{ ...pass, costUsd: null }]).costUsd).toEqual({ run: null, perCall: null })

    const report = toMarkdown(summary, [pass, fail], { model: "glm-5.3-flash", provider: "isoquant", startedAt: "2026-12-09" })
    expect(report).toContain("| Tool-call accuracy (right action) | 50.0% |")
    expect(report).toContain("**add-income-salary** “add salary as 152000” (didn't parse)")
  })
})

describe("eval cases", () => {
  it("have unique ids, and every one checks which tool was picked", () => {
    const ids = CASES.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const item of CASES) expect(item.expect).toHaveProperty("kind")
  })
})
