import { describe, expect, it, vi } from "vitest"

import { MerchantRuleService } from "../src/modules/merchant-rules/merchant-rule.service.js"

const userA = "ac76ac05-412e-423f-8c9e-362df136c86e"
const userB = "b7e1c2d3-4f5a-6789-abcd-ef0123456789"
const shoppingId = "a85c5226-9ac2-4790-b3b4-99d206c7385e"
const foodId = "c1a2b3c4-d5e6-4789-a012-3456789abcde"

function createService() {
  const rules = new Map<string, { merchantPattern: string; canonicalMerchant: string; categoryId: string; userId: string; category: { name: string } }>()
  const repository = {
    upsert: vi.fn(async (input) => {
      const key = `${input.userId}:${input.merchantPattern}`
      const saved = {
        ...input,
        category: { name: input.categoryId === shoppingId ? "Shopping" : "Food" },
      }
      rules.set(key, saved)
      return saved
    }),
    listByUser: vi.fn(async (userId: string) =>
      [...rules.values()].filter((rule) => rule.userId === userId),
    ),
    findByPattern: vi.fn(async (userId: string, merchantPattern: string) =>
      rules.get(`${userId}:${merchantPattern}`) ?? null,
    ),
    deleteByPattern: vi.fn(async (userId: string, merchantPattern: string) =>
      rules.delete(`${userId}:${merchantPattern}`),
    ),
  }

  return { service: new MerchantRuleService(repository as never), repository }
}

describe("merchant rule service", () => {
  it("still finds a rule saved under the bank's name, from before names were cleaned", async () => {
    const { service, repository } = createService()
    // As an old rule was stored: the raw name was its own canonical form then.
    await repository.upsert({ userId: userA, merchantPattern: "blinkmercepvtltd", canonicalMerchant: "BLINKMERCEPVTLTD", categoryId: shoppingId })
    const ruled = await service.apply(userA, "Blinkit", "BLINKMERCEPVTLTD")
    expect(ruled.categoryId).toBe(shoppingId)
    expect(await service.apply(userA, "Blinkit")).toMatchObject({ categoryId: null })
  })

  it("creates, updates, lists, and deletes a rule", async () => {
    const { service } = createService()

    const created = await service.upsertRule({
      userId: userA,
      merchant: "  Amazon   Pay ",
      categoryId: shoppingId,
    })

    expect(created).toMatchObject({
      merchantPattern: "amazon pay",
      canonicalMerchant: "Amazon Pay",
      categoryId: shoppingId,
    })

    const updated = await service.upsertRule({
      userId: userA,
      merchant: "amazon pay",
      categoryId: foodId,
    })

    expect(updated?.categoryId).toBe(foodId)
    expect(await service.listRules(userA)).toHaveLength(1)

    expect(await service.deleteRule(userA, "Amazon Pay")).toBe(true)
    expect(await service.deleteRule(userA, "Amazon Pay")).toBe(false)
  })

  it("matches the normalized merchant exactly and stays user scoped", async () => {
    const { service } = createService()

    await service.upsertRule({
      userId: userA,
      merchant: "Amazon Pay",
      categoryId: shoppingId,
    })

    expect(await service.apply(userA, "amazon   pay")).toEqual({
      merchant: "Amazon Pay",
      categoryId: shoppingId,
    })
    expect(await service.apply(userA, "Amazon")).toEqual({
      merchant: "Amazon",
      categoryId: null,
    })
    expect(await service.apply(userB, "Amazon Pay")).toEqual({
      merchant: "Amazon Pay",
      categoryId: null,
    })
  })
})
