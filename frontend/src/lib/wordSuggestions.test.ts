import { describe, expect, it } from "vitest"
import { suggestWords } from "./wordSuggestions"

describe("suggestWords", () => {
  it("offers the free command for a lone word that starts one", () => {
    const [first] = suggestWords("goa")
    expect(first).toEqual({ kind: "command", label: "/goals", command: "/goals" })
    expect(suggestWords("ins")[0]).toMatchObject({ kind: "command", command: "/insights" })
  })

  it("finishes the word being typed, keeping what came before", () => {
    const words = suggestWords("450 groc")
    expect(words[0]).toEqual({ kind: "word", label: "groceries", text: "450 groceries " })
    expect(words.some((item) => item.kind === "command")).toBe(false)
  })

  it("puts the person's own categories first", () => {
    const words = suggestWords("200 Sup", ["Supplements", "Food"])
    expect(words[0]).toMatchObject({ kind: "word", label: "Supplements", text: "200 Supplements " })
  })

  it("stays quiet for one letter, a finished word, numbers, or a /command", () => {
    expect(suggestWords("g")).toEqual([])
    expect(suggestWords("rent ")).toEqual([])
    expect(suggestWords("450")).toEqual([])
    expect(suggestWords("/go")).toEqual([])
    expect(suggestWords("food")).not.toContainEqual(expect.objectContaining({ label: "food" }))
  })

  it("shows at most three", () => {
    expect(suggestWords("s").length).toBe(0)
    expect(suggestWords("sp").length).toBeLessThanOrEqual(3)
  })
})
