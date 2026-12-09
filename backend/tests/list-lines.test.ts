import { describe, expect, it } from "vitest"
import { replies } from "../src/modules/assistant/replies.js"

const budget = (category: string, amount: string, spent: string) => ({
  category,
  amount,
  spent,
  percentage: (Number(spent) / Number(amount)) * 100,
})

describe("list lines", () => {
  it("names the budget that's furthest over", () => {
    expect(replies.listLine("ENGLISH", { type: "budgets", items: [budget("Food", "8000", "12050")] })).toBe("1 budget · Food is ₹4,050 over.")
    expect(replies.listLine("HINGLISH", { type: "budgets", items: [budget("Food", "8000", "12050")] })).toBe("1 budget · Food ₹4,050 over hai.")
    expect(
      replies.listLine("ENGLISH", { type: "budgets", items: [budget("Food", "8000", "9000"), budget("Travel", "1000", "1500")] }),
    ).toBe("2 budgets · 2 are over.")
    expect(replies.listLine("ENGLISH", { type: "budgets", items: [budget("Food", "8000", "7000"), budget("Rent", "9000", "100")] })).toBe(
      "2 budgets · Food is close to its limit.",
    )
    expect(replies.listLine("HINDI", { type: "budgets", items: [budget("Food", "8000", "100")] })).toBe("1 बजट · सब सीमा में हैं।")
  })

  it("sums goals and what repeats each month", () => {
    expect(replies.listLine("ENGLISH", { type: "goals", items: [{ saved: "20000" }, { saved: "5000.50" }] })).toBe("2 goals · ₹25,001 saved so far.")
    expect(
      replies.listLine("ENGLISH", {
        type: "recurring",
        items: [
          { amount: "649", type: "EXPENSE", isActive: true, frequency: "MONTHLY" },
          { amount: "1200", type: "EXPENSE", isActive: true, frequency: "YEARLY" },
          { amount: "99", type: "EXPENSE", isActive: false, frequency: "MONTHLY" },
        ],
      }),
    ).toBe("3 repeating payments · about ₹749 a month going out.")
    expect(replies.listLine("ENGLISH", { type: "rules", items: [{}] })).toBe("1 merchant rule.")
  })
})
