import { describe, expect, it, vi } from "vitest"

import { AIService } from "../src/modules/ai/ai.service.js"
import type { AIProvider } from "../src/modules/ai/ai.provider.js"

function providerReturning(content: string): AIProvider {
  return {
    name: "fake",
    complete: vi.fn(async () => content),
  }
}

describe("AIService", () => {
  it("returns a valid CREATE_TRANSACTION intent", async () => {
    const provider = providerReturning(
      JSON.stringify({
        intent: "CREATE_TRANSACTION",
        type: "INCOME",
        amount: "210000",
        merchant: "Salary",
        currency: "inr",
        transactionDate: null,
      }),
    )
    const service = new AIService(provider)

    await expect(service.parseFinancialIntent("got salary of 2.1 lakh")).resolves.toEqual({
      intent: "CREATE_TRANSACTION",
      type: "INCOME",
      amount: "210000",
      merchant: "Salary",
      currency: "INR",
      transactionDate: null,
    })

    expect(provider.complete).toHaveBeenCalledWith(
      expect.objectContaining({
        user: "got salary of 2.1 lakh",
        system: expect.stringContaining("CREATE_TRANSACTION"),
      }),
    )
  })

  it("returns a valid CREATE_TRANSACTIONS intent unchanged", async () => {
    const transactions = [
      {
        type: "EXPENSE" as const,
        amount: "450",
        merchant: "Swiggy",
        currency: "INR",
        transactionDate: null,
      },
    ]

    const service = new AIService(
      providerReturning(
        JSON.stringify({
          intent: "CREATE_TRANSACTIONS",
          transactions,
        }),
      ),
    )

    await expect(service.parseFinancialIntent("spent 450 on Swiggy")).resolves.toEqual({
      intent: "CREATE_TRANSACTIONS",
      transactions,
    })
  })

  it("returns CREATE_TRANSACTIONS with two transactions unchanged", async () => {
    const provider = providerReturning(
      JSON.stringify({
        intent: "CREATE_TRANSACTIONS",
        transactions: [
          {
            type: "INCOME",
            amount: "50000",
            merchant: "Salary",
            currency: "INR",
            transactionDate: null,
          },
          {
            type: "TRANSFER",
            amount: "500",
            merchant: "Mom",
            currency: "INR",
            transactionDate: null,
          },
        ],
      }),
    )
    const service = new AIService(provider)

    await expect(
      service.parseFinancialIntent("received 50000 salary and transferred 500 to mom"),
    ).resolves.toEqual({
      intent: "CREATE_TRANSACTIONS",
      transactions: [
        {
          type: "INCOME",
          amount: "50000",
          merchant: "Salary",
          currency: "INR",
          transactionDate: null,
        },
        {
          type: "TRANSFER",
          amount: "500",
          merchant: "Mom",
          currency: "INR",
          transactionDate: null,
        },
      ],
    })

    expect(provider.complete).toHaveBeenCalledWith(
      expect.objectContaining({
        user: "received 50000 salary and transferred 500 to mom",
        system: expect.stringMatching(
          /CREATE_TRANSACTIONS[\s\S]*received 50000 salary and transferred 500 to mom/,
        ),
      }),
    )
  })

  it("instructs the model with Devanagari Hindi and Latin Hinglish examples", async () => {
    const provider = providerReturning(JSON.stringify({ intent: "UNKNOWN" }))
    const service = new AIService(provider)

    await service.parseFinancialIntent("hello")

    const system = vi.mocked(provider.complete).mock.calls[0]?.[0]?.system ?? ""

    expect(system).toContain(
      "Use HINDI when the user message contains Devanagari/Hindi script, even if English words or brand names are mixed in.",
    )
    expect(system).toContain(
      '"500 Swiggy में जोड़ दिया" -> {"intent":"CREATE_TRANSACTION","language":"HINDI"',
    )
    expect(system).toContain(
      '"मैंने Swiggy पर 500 खर्च किए" -> {"intent":"CREATE_TRANSACTION","language":"HINDI"',
    )
    expect(system).toContain(
      '"Swiggy mein 500 add kar diya" -> {"intent":"CREATE_TRANSACTION","language":"HINGLISH"',
    )
    expect(system).toContain(
      '"I spent 500 on Swiggy" -> {"intent":"CREATE_TRANSACTION","language":"ENGLISH"',
    )
  })

  it("returns GET_SUMMARY", async () => {
    const service = new AIService(
      providerReturning(JSON.stringify({ intent: "GET_SUMMARY" })),
    )

    await expect(
      service.parseFinancialIntent("how much did I spend this month?"),
    ).resolves.toEqual({
      intent: "GET_SUMMARY",
    })
  })

  it("turns a misclassified monthly assessment into GET_INSIGHTS", async () => {
    const service = new AIService(
      providerReturning(
        JSON.stringify({
          intent: "GET_TRANSACTIONS",
          language: "ENGLISH",
          category: null,
          type: null,
          dateFrom: "this_month",
          dateTo: null,
          minAmount: null,
          maxAmount: null,
          sortBy: "DATE_DESC",
          limit: null,
        }),
      ),
    )

    await expect(
      service.parseFinancialIntent("How am I doing this month?"),
    ).resolves.toEqual({
      intent: "GET_INSIGHTS",
      language: "ENGLISH",
    })
  })

  it("turns a savings purpose misread as a category into CREATE_GOAL", async () => {
    const cases = [
      ["I want to save 2 lakh for a bike", "Bike", "200000"],
      ["Create a goal for my Europe trip of 1 lakh", "Europe Trip", "100000"],
      ["I want to save 50k for a new iPhone", "New iPhone", "50000"],
      ["Bike ke liye 2 lakh ka goal bana do", "Bike", "200000"],
      ["मुझे बाइक के लिए 2 लाख बचाने हैं", "बाइक", "200000"],
    ] as const

    for (const [text, name, targetAmount] of cases) {
      const service = new AIService(
        providerReturning(
          JSON.stringify({
            intent: "CREATE_BUDGET",
            language: "ENGLISH",
            category: "bike",
            amount: targetAmount,
          }),
        ),
      )

      await expect(service.parseFinancialIntent(text)).resolves.toEqual({
        intent: "CREATE_GOAL",
        language: "ENGLISH",
        goal: { name, targetAmount, currency: "INR", targetDate: null },
      })
    }
  })

  it("keeps the amount and purpose when the model drops a multiplier", async () => {
    const cases = [
      ["I want to save 2 lakh for a bike", "Bike", "200000", null],
      ["Create a goal for 2L for a bus", "Bus", "200000", null],
      ["Create a goal to save ₹1 thousand for a headphone by December 2026", "Headphone", "1000", "2026-12-31"],
      ["Headphone ke liye 2 lakh ka goal bana do", "Headphone", "200000", null],
      ["मुझे लैपटॉप के लिए 2 लाख बचाने हैं", "लैपटॉप", "200000", null],
    ] as const

    for (const [text, name, targetAmount, targetDate] of cases) {
      const service = new AIService(
        providerReturning(
          JSON.stringify({
            intent: "CREATE_GOAL",
            language: "ENGLISH",
            goal: { name: "2L For A Bus", targetAmount: "2", currency: "INR", targetDate: null },
          }),
        ),
      )

      await expect(service.parseFinancialIntent(text)).resolves.toMatchObject({
        intent: "CREATE_GOAL",
        goal: { name, targetAmount, currency: "INR", targetDate },
      })
    }
  })

  it("maps goal lists, including active goals, to GET_GOALS", async () => {
    const cases = [
      ["Show my goals", null],
      ["Mere goals dikhao", null],
      ["मेरे goals दिखाओ", null],
      ["Show my active goals", "ACTIVE"],
      ["Mere active goals dikhao", "ACTIVE"],
    ] as const

    for (const [text, scope] of cases) {
      const service = new AIService(providerReturning(JSON.stringify({ intent: "UNKNOWN" })))
      await expect(service.parseFinancialIntent(text)).resolves.toMatchObject({
        intent: "GET_GOALS",
        scope,
      })
    }
  })

  it("classifies goal create, contribution, progress, history, update, and delete", async () => {
    const cases: Array<{ text: string; intent: string; extra: Record<string, unknown> }> = [
      { text: "I want to save 2 lakh for a car", intent: "CREATE_GOAL", extra: { goal: { name: "Car", targetAmount: "200000", targetDate: null } } },
      { text: "I want to save 2 lakh for a car by December 2027", intent: "CREATE_GOAL", extra: { goal: { name: "Car", targetAmount: "200000", targetDate: "2027-12-31" } } },
      { text: "I saved 50k for my car", intent: "CREATE_GOAL_CONTRIBUTION", extra: { goalName: "Car", amount: "50000" } },
      { text: "Add 50k to my car goal", intent: "CREATE_GOAL_CONTRIBUTION", extra: { goalName: "Car", amount: "50000" } },
      { text: "Put 50k into my car goal", intent: "CREATE_GOAL_CONTRIBUTION", extra: { goalName: "Car", amount: "50000" } },
      { text: "Save 50k for my car", intent: "CREATE_GOAL_CONTRIBUTION", extra: { goalName: "Car", amount: "50000" } },
      { text: "How much more do I need for my car?", intent: "GET_GOAL_PROGRESS", extra: { goalName: "Car" } },
      { text: "How much have I saved for my car?", intent: "GET_GOAL_PROGRESS", extra: { goalName: "Car" } },
      { text: "How much is left for my car goal?", intent: "GET_GOAL_PROGRESS", extra: { goalName: "Car" } },
      { text: "Show my car contributions", intent: "GET_GOAL_CONTRIBUTIONS", extra: { goalName: "Car" } },
      { text: "Show contributions for my car", intent: "GET_GOAL_CONTRIBUTIONS", extra: { goalName: "Car" } },
      { text: "Show my car goal", intent: "GET_GOAL", extra: { goalName: "Car" } },
      { text: "Show my MacBook goal", intent: "GET_GOAL", extra: { goalName: "MacBook" } },
      { text: "Update my car goal to 5 lakh", intent: "UPDATE_GOAL", extra: { goalName: "Car", changes: { targetAmount: "500000" } } },
      { text: "set my goal to buy a car", intent: "CREATE_GOAL", extra: { goal: { name: "Car", targetAmount: null } } },
      { text: "set my goal for a car", intent: "CREATE_GOAL", extra: { goal: { name: "Car", targetAmount: null } } },
      { text: "I want my goal to be buying a car", intent: "CREATE_GOAL", extra: { goal: { name: "Car", targetAmount: null } } },
      { text: "make my goal buying a car", intent: "CREATE_GOAL", extra: { goal: { name: "Car", targetAmount: null } } },
      { text: "Change my car goal to 6 lakh", intent: "UPDATE_GOAL", extra: { goalName: "Car", changes: { targetAmount: "600000" } } },
      { text: "Delete my car goal", intent: "DELETE_GOAL", extra: { goalName: "Car" } },
      { text: "Remove my car goal", intent: "DELETE_GOAL", extra: { goalName: "Car" } },
      { text: "Show my goals", intent: "GET_GOALS", extra: { scope: null } },
      { text: "Mere goals dikhao", intent: "GET_GOALS", extra: { scope: null } },
      { text: "मेरे goals दिखाओ", intent: "GET_GOALS", extra: { scope: null } },
      { text: "What goals do I have?", intent: "GET_GOALS", extra: { scope: null } },
      { text: "List all my goals", intent: "GET_GOALS", extra: { scope: null } },
      { text: "Show my active goals", intent: "GET_GOALS", extra: { scope: "ACTIVE" } },
      { text: "Mere active goals dikhao", intent: "GET_GOALS", extra: { scope: "ACTIVE" } },
      { text: "Show active goals", intent: "GET_GOALS", extra: { scope: "ACTIVE" } },
      { text: "Make my car goal 5 lakh", intent: "UPDATE_GOAL", extra: { goalName: "Car", changes: { targetAmount: "500000" } } },
      { text: "Show my active goals", intent: "GET_GOALS", extra: { scope: "ACTIVE" } },
      { text: "Mere goals dikhao", intent: "GET_GOALS", extra: { scope: null } },
      { text: "Mere active goals dikhao", intent: "GET_GOALS", extra: { scope: "ACTIVE" } },
    ]

    for (const item of cases) {
      const service = new AIService(providerReturning(JSON.stringify({ intent: "UNKNOWN" })))
      await expect(service.parseFinancialIntent(item.text)).resolves.toMatchObject({
        intent: item.intent,
        ...item.extra,
      })
    }
  })

  it("does not treat an unnamed goal change as a filled-in update", async () => {
    const service = new AIService(providerReturning(JSON.stringify({ intent: "UNKNOWN" })))
    await expect(service.parseFinancialIntent("change my goal to buy a car")).resolves.toEqual({
      intent: "UPDATE_GOAL",
      goalId: null,
      goalName: null,
      changes: {},
    })
  })

  it("keeps a goal list as GET_GOALS even when the model picks another intent", async () => {
    const service = new AIService(
      providerReturning(JSON.stringify({ intent: "GET_SUMMARY", language: "ENGLISH" })),
    )

    await expect(service.parseFinancialIntent("Show my goals")).resolves.toMatchObject({
      intent: "GET_GOALS",
      scope: null,
    })
  })

  it("keeps spending on a purchase as CREATE_TRANSACTION", async () => {
    const service = new AIService(
      providerReturning(
        JSON.stringify({
          intent: "CREATE_TRANSACTION",
          language: "ENGLISH",
          type: "EXPENSE",
          amount: "200000",
          merchant: "bike",
          currency: "INR",
          transactionDate: null,
        }),
      ),
    )

    await expect(service.parseFinancialIntent("I spent 2 lakh on a bike")).resolves.toMatchObject({
      intent: "CREATE_TRANSACTION",
      amount: "200000",
      merchant: "bike",
    })
  })

  it("resolves a saved amount to a goal contribution, not a category", async () => {
    const service = new AIService(
      providerReturning(
        JSON.stringify({ intent: "GET_BUDGET_STATUS", language: "ENGLISH", category: "bike" }),
      ),
    )

    await expect(service.parseFinancialIntent("I saved 20k for my bike")).resolves.toEqual({
      intent: "CREATE_GOAL_CONTRIBUTION",
      language: "ENGLISH",
      goalId: null,
      goalName: "Bike",
      amount: "20000",
      note: null,
    })
  })

  it("resolves savings progress to the goal name, not a category", async () => {
    const service = new AIService(
      providerReturning(
        JSON.stringify({ intent: "GET_BUDGET_STATUS", language: "ENGLISH", category: "bike" }),
      ),
    )

    await expect(
      service.parseFinancialIntent("How much have I saved for my bike?"),
    ).resolves.toEqual({
      intent: "GET_GOAL_PROGRESS",
      language: "ENGLISH",
      goalId: null,
      goalName: "Bike",
    })
  })

  it("keeps an explicit transaction list as GET_TRANSACTIONS", async () => {
    const listed = {
      intent: "GET_TRANSACTIONS" as const,
      language: "ENGLISH" as const,
      type: "EXPENSE" as const,
      dateFrom: "this_month",
    }
    const service = new AIService(providerReturning(JSON.stringify(listed)))

    await expect(
      service.parseFinancialIntent("Show my expenses this month"),
    ).resolves.toMatchObject(listed)
  })

  it("returns GET_TRANSACTIONS", async () => {
    const service = new AIService(
      providerReturning(JSON.stringify({ intent: "GET_TRANSACTIONS" })),
    )

    await expect(service.parseFinancialIntent("show my recent transactions")).resolves.toEqual({
      intent: "GET_TRANSACTIONS",
    })
  })

  it("returns UNKNOWN when the provider response is not a valid intent", async () => {
    const service = new AIService(
      providerReturning('{"intent":"CREATE_TRANSACTION","amount":"10k"}'),
    )

    await expect(service.parseFinancialIntent("sent 10k to mom")).resolves.toEqual({
      intent: "UNKNOWN",
    })
  })

  it("reads JSON wrapped in a markdown fence", async () => {
    const service = new AIService(
      providerReturning(`\`\`\`json
{"intent":"GET_SUMMARY"}
\`\`\``),
    )

    await expect(
      service.parseFinancialIntent("how much did I spend this month?"),
    ).resolves.toEqual({
      intent: "GET_SUMMARY",
    })
  })

  it("drops an invalid transaction date instead of rejecting the expense", async () => {
    const service = new AIService(
      providerReturning(
        JSON.stringify({
          intent: "CREATE_TRANSACTION",
          type: "EXPENSE",
          amount: "450",
          merchant: "Swiggy",
          currency: "INR",
          transactionDate: "yesterday",
        }),
      ),
    )

    await expect(service.parseFinancialIntent("spent 450 on Swiggy")).resolves.toEqual({
      intent: "CREATE_TRANSACTION",
      type: "EXPENSE",
      amount: "450",
      merchant: "Swiggy",
      currency: "INR",
      transactionDate: null,
    })
  })
})
