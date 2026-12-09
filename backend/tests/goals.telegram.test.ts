import { beforeEach, describe, expect, it, vi } from "vitest"

import { financialIntentSchema } from "../src/modules/ai/ai.schemas.js"
import { AIService } from "../src/modules/ai/ai.service.js"
import type { AIProvider } from "../src/modules/ai/ai.provider.js"
import { handleIntent } from "../src/modules/telegram/intent.handler.js"
import { applyPendingGoalChoice } from "../src/modules/telegram/goal-replies.js"
import { resolveIntent } from "../src/modules/telegram/message.router.js"
import type { TelegramMessage } from "../src/modules/telegram/telegram.types.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherGoalId = "99999999-9999-4999-8999-999999999999"
const goalId = "11111111-1111-4111-8111-111111111111"
const otherId = "33333333-3333-4333-8333-333333333333"
const contributionId = "22222222-2222-4222-8222-222222222222"

const { goalService, goalContributionService, pendingActionService, preferencesService, categoryService, transactionService } = vi.hoisted(() => ({
  goalService: {
    createGoal: vi.fn(),
    getGoalsWithProgress: vi.fn(),
    getGoalById: vi.fn(),
    getGoalWithProgress: vi.fn(),
    updateGoal: vi.fn(),
    deleteGoal: vi.fn(),
  },
  goalContributionService: {
    createContribution: vi.fn(),
    getGoalProgress: vi.fn(),
    listContributions: vi.fn(),
    getContribution: vi.fn(),
    deleteContribution: vi.fn(),
  },
  pendingActionService: {
    saveGoal: vi.fn(),
    getActiveGoal: vi.fn(),
    clearGoal: vi.fn(),
  },
  preferencesService: { find: vi.fn() },
  categoryService: {
    getCategoryById: vi.fn(),
    getCategoryBySlug: vi.fn(),
    getCategories: vi.fn(),
    findByName: vi.fn(),
  },
  transactionService: { createTransaction: vi.fn() },
}))

vi.mock("../src/modules/index.js", () => ({
  goalService,
  goalContributionService,
  pendingActionService,
  preferencesService,
  budgetService: {},
  categoryService,
  financialService: {},
  transactionService,
  insightsService: {},
  merchantRuleService: {},
  recurringTransactionService: {},
}))

const message: TelegramMessage = {
  message_id: 1,
  date: 1,
  text: "goal",
  from: { id: 1, is_bot: false, first_name: "Vaibhav" },
  chat: { id: 42, type: "private" },
}

function bike(overrides: Record<string, unknown> = {}) {
  return {
    id: goalId,
    userId,
    name: "Bike",
    targetAmount: "200000.00",
    currency: "INR",
    targetDate: new Date("2026-12-30T00:00:00.000Z"),
    status: "ACTIVE",
    contributedAmount: "60000.00",
    remainingAmount: "140000.00",
    progressPercentage: 30,
    ...overrides,
  }
}

describe("goal telegram intents", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    preferencesService.find.mockResolvedValue({ language: "ENGLISH" })
    goalService.getGoalsWithProgress.mockResolvedValue([bike()])
    goalService.getGoalWithProgress.mockResolvedValue(bike())
    goalService.getGoalById.mockResolvedValue(bike())
    goalService.createGoal.mockResolvedValue(bike({ contributedAmount: undefined }))
    goalContributionService.getGoalProgress.mockResolvedValue({
      goalId,
      targetAmount: "200000.00",
      contributedAmount: "80000.00",
      remainingAmount: "120000.00",
      progressPercentage: 40,
      currency: "INR",
      targetDate: null,
      status: "ACTIVE",
    })
    goalContributionService.createContribution.mockResolvedValue({ id: contributionId, amount: "20000.00" })
    goalContributionService.listContributions.mockResolvedValue([
      { id: contributionId, amount: "20000.00", contributionDate: new Date("2026-09-24T00:00:00.000Z"), note: "September savings" },
    ])
    goalContributionService.getContribution.mockResolvedValue({ id: contributionId, amount: "10000.00" })
    goalContributionService.deleteContribution.mockResolvedValue(true)
    pendingActionService.getActiveGoal.mockResolvedValue(null)
  })

  it("accepts goal intents in the shared schema", () => {
    for (const intent of [
      "CREATE_GOAL",
      "GET_GOALS",
      "GET_GOAL",
      "UPDATE_GOAL",
      "DELETE_GOAL",
      "CREATE_GOAL_CONTRIBUTION",
      "GET_GOAL_PROGRESS",
      "GET_GOAL_CONTRIBUTIONS",
      "DELETE_GOAL_CONTRIBUTION",
      "UNKNOWN",
    ]) {
      if (intent === "CREATE_GOAL") {
        expect(financialIntentSchema.safeParse({ intent, goal: { name: "Bike", targetAmount: "200000", currency: "INR", targetDate: "2026-12-30" } }).success).toBe(true)
      } else if (intent === "UPDATE_GOAL") {
        expect(financialIntentSchema.safeParse({ intent, goalName: "Bike", changes: { targetAmount: "250000" } }).success).toBe(true)
      } else if (intent === "CREATE_GOAL_CONTRIBUTION") {
        expect(financialIntentSchema.safeParse({ intent, goalName: "Bike", amount: "20000" }).success).toBe(true)
      } else if (intent === "UNKNOWN") {
        expect(financialIntentSchema.safeParse({ intent }).success).toBe(true)
      } else {
        expect(financialIntentSchema.safeParse({ intent, goalName: "Bike" }).success).toBe(true)
      }
    }
  })

  it("keeps spending, saving, transactions, and insights distinct", () => {
    expect(financialIntentSchema.safeParse({ intent: "CREATE_TRANSACTION", type: "EXPENSE", amount: "10000", merchant: "bike", currency: "INR", transactionDate: null }).success).toBe(true)
    expect(financialIntentSchema.safeParse({ intent: "CREATE_GOAL_CONTRIBUTION", goalName: "Bike", amount: "10000" }).success).toBe(true)
    expect(financialIntentSchema.safeParse({ intent: "GET_TRANSACTIONS", merchant: "bike" }).success).toBe(true)
    expect(financialIntentSchema.safeParse({ intent: "GET_GOAL_PROGRESS", goalName: "Bike" }).success).toBe(true)
    expect(financialIntentSchema.safeParse({ intent: "GET_INSIGHTS" }).success).toBe(true)
  })

  it("creates a goal and asks when name or amount is missing", async () => {
    const created = await handleIntent({ intent: "CREATE_GOAL", language: "ENGLISH", goal: { name: "Bike", targetAmount: "200000", currency: "INR", targetDate: "2026-12-30" } }, { userId, message, aiEnabled: true })
    expect(created).toContain("Goal created")
    expect(created).toContain("₹2,00,000")
    expect(created).toContain("30 Dec 2026")
    expect(goalService.createGoal).toHaveBeenCalledWith(expect.objectContaining({ userId, name: "Bike", targetAmount: "200000" }))
    expect(categoryService.getCategories).not.toHaveBeenCalled()
    expect(categoryService.getCategoryBySlug).not.toHaveBeenCalled()
    expect(categoryService.findByName).not.toHaveBeenCalled()
    expect(transactionService.createTransaction).not.toHaveBeenCalled()

    const missingAmount = await handleIntent({ intent: "CREATE_GOAL", goal: { name: "Bike", targetAmount: null } }, { userId, message, aiEnabled: true })
    expect(missingAmount).toContain("How much")
    const missingName = await handleIntent({ intent: "CREATE_GOAL", goal: { name: null, targetAmount: "200000" } }, { userId, message, aiEnabled: true })
    expect(missingName).toContain("What are you saving")
  })

  it("stores a missing goal amount and applies the next amount without a transaction", async () => {
    const asked = await handleIntent(
      { intent: "CREATE_GOAL", language: "ENGLISH", goal: { name: "Smart Watch", targetAmount: null, currency: "INR", targetDate: null } },
      { userId, message, aiEnabled: true },
    )
    expect(asked).toContain("How much do you want to save for Smart Watch?")
    expect(pendingActionService.saveGoal).toHaveBeenCalledWith(expect.objectContaining({
      type: "GOAL_CREATE",
      payload: expect.objectContaining({ goalName: "Smart Watch", missingField: "targetAmount", currency: "INR" }),
    }))

    pendingActionService.getActiveGoal.mockImplementation(async (_user: string, _chat: string, type: string) => {
      if (type !== "GOAL_CREATE") return null
      return { payload: { goalName: "Smart Watch", missingField: "targetAmount", currency: "INR", targetDate: null } }
    })
    goalService.createGoal.mockResolvedValue(bike({ name: "Smart Watch", targetAmount: "30000.00" }))

    const created = await applyPendingGoalChoice(userId, "42", "30000")
    expect(created).toContain("Goal created")
    expect(created).toContain("Smart Watch")
    expect(created).toContain("₹30,000")
    expect(goalService.createGoal).toHaveBeenCalledWith(expect.objectContaining({
      name: "Smart Watch",
      targetAmount: "30000",
    }))
    expect(transactionService.createTransaction).not.toHaveBeenCalled()
  })

  it("resolves one named goal and does not offer an unrelated goal", async () => {
    const car = bike({ id: otherId, name: "Car", targetAmount: "200000.00", contributedAmount: "50000.00", remainingAmount: "150000.00", progressPercentage: 25 })
    goalService.getGoalsWithProgress.mockResolvedValue([bike(), car])
    goalService.getGoalById.mockImplementation(async (_user: string, id: string) => (id === otherId ? car : bike()))
    goalService.getGoalWithProgress.mockImplementation(async (_user: string, id: string) => (id === otherId ? car : bike()))
    goalService.deleteGoal.mockResolvedValue(true)
    goalService.updateGoal.mockResolvedValue(car)

    const deleted = await handleIntent({ intent: "DELETE_GOAL", language: "ENGLISH", goalName: "Car" }, { userId, message, aiEnabled: true })
    expect(deleted).toContain("Deleted your Car goal")
    expect(deleted).not.toContain("Bike")
    expect(goalService.deleteGoal).toHaveBeenCalledWith(userId, otherId)
    expect(goalService.getGoalsWithProgress).toHaveBeenCalledWith({ userId })

    goalService.createGoal.mockClear()
    goalContributionService.createContribution.mockClear()
    const updated = await handleIntent(
      { intent: "UPDATE_GOAL", language: "ENGLISH", goalName: "Car", changes: { targetAmount: "500000" } },
      { userId, message, aiEnabled: true },
    )
    expect(goalService.updateGoal).toHaveBeenCalledWith(userId, otherId, expect.objectContaining({ targetAmount: "500000" }))
    expect(goalService.createGoal).not.toHaveBeenCalled()
    expect(updated).toContain("Car")

    const progress = await handleIntent({ intent: "GET_GOAL_PROGRESS", language: "ENGLISH", goalName: "Car" }, { userId, message, aiEnabled: true })
    expect(progress).toContain("₹1,50,000 remaining")
    expect(progress).toContain("25% complete")
    expect(progress).not.toContain("16.666")

    goalContributionService.listContributions.mockResolvedValue([
      { id: contributionId, amount: "50000.00", contributionDate: new Date("2026-09-25T00:00:00.000Z"), note: null },
    ])
    goalContributionService.getGoalProgress.mockResolvedValue({ contributedAmount: "50000.00" })
    const history = await handleIntent({ intent: "GET_GOAL_CONTRIBUTIONS", language: "ENGLISH", goalName: "Car" }, { userId, message, aiEnabled: true })
    expect(history).toContain("Car contributions")
    expect(history).toContain("₹50,000")
    expect(history).toContain("Total contributed")
    expect(transactionService.createTransaction).not.toHaveBeenCalled()
  })

  it("asks which matching goal when more than one name matches", async () => {
    goalService.getGoalsWithProgress.mockResolvedValue([
      bike({ id: goalId, name: "Car" }),
      bike({ id: otherId, name: "Car Upgrade" }),
    ])
    const text = await handleIntent({ intent: "DELETE_GOAL", goalName: "Car" }, { userId, message, aiEnabled: true })
    expect(text).toContain("Which goal")
    expect(text).toContain("Car Upgrade")
    expect(pendingActionService.saveGoal).toHaveBeenCalledWith(expect.objectContaining({
      type: "GOAL_DISAMBIGUATION",
      payload: expect.objectContaining({ candidateIds: [goalId, otherId] }),
    }))
    expect(goalService.deleteGoal).not.toHaveBeenCalled()
  })

  it("does not find another user's goal", async () => {
    goalService.getGoalsWithProgress.mockResolvedValue([])
    const text = await handleIntent({ intent: "DELETE_GOAL", goalName: "Car" }, { userId, message, aiEnabled: true })
    expect(text).toContain("couldn't find a goal called Car")
    expect(goalService.deleteGoal).not.toHaveBeenCalled()
  })

  it("records a bare save against the existing goal instead of creating another one", async () => {
    const car = bike({ id: otherId, name: "Car" })
    goalService.getGoalsWithProgress.mockResolvedValue([bike(), car])
    const text = await handleIntent(
      { intent: "CREATE_GOAL", language: "ENGLISH", goal: { name: "Car", targetAmount: "50000", currency: "INR", targetDate: null } },
      { userId, message: { ...message, text: "Save 50k for my car" }, aiEnabled: true },
    )
    expect(text).toContain("Added")
    expect(goalContributionService.createContribution).toHaveBeenCalledWith(expect.objectContaining({ goalId: otherId, amount: "50000" }))
    expect(goalService.createGoal).not.toHaveBeenCalled()
    expect(transactionService.createTransaction).not.toHaveBeenCalled()
  })

  it("updates only the target and deletes only the named goal", async () => {
    const deadline = new Date("2027-12-31T00:00:00.000Z")
    const car = bike({ id: otherId, name: "Car", targetAmount: "200000.00", targetDate: deadline })
    const macbook = bike({ id: goalId, name: "MacBook" })
    goalService.getGoalsWithProgress.mockResolvedValue([bike(), car, macbook])
    goalService.getGoalById.mockImplementation(async (_user: string, id: string) => {
      if (id === otherId) return car
      if (id === goalId) return macbook
      return bike()
    })
    goalService.updateGoal.mockResolvedValue({ ...car, targetAmount: "500000.00" })
    goalService.getGoalWithProgress.mockResolvedValue({ ...car, targetAmount: "500000.00" })
    goalService.deleteGoal.mockResolvedValue(true)

    await handleIntent(
      { intent: "UPDATE_GOAL", language: "ENGLISH", goalName: "Car", changes: { targetAmount: "500000" } },
      { userId, message, aiEnabled: true },
    )
    expect(goalService.updateGoal).toHaveBeenCalledWith(
      userId,
      otherId,
      expect.objectContaining({ targetAmount: "500000" }),
    )
    const update = goalService.updateGoal.mock.calls[0]?.[2] as { name?: string; targetDate?: Date }
    expect(update.name).toBeUndefined()
    expect(update.targetDate).toBeUndefined()
    expect(goalService.createGoal).not.toHaveBeenCalled()
    expect(goalContributionService.createContribution).not.toHaveBeenCalled()
    expect(transactionService.createTransaction).not.toHaveBeenCalled()

    const deleted = await handleIntent({ intent: "DELETE_GOAL", language: "ENGLISH", goalName: "Car" }, { userId, message, aiEnabled: true })
    expect(deleted).toContain("Deleted your Car goal")
    expect(goalService.deleteGoal).toHaveBeenCalledTimes(1)
    expect(goalService.deleteGoal).toHaveBeenCalledWith(userId, otherId)
  })

  it("lists goals from service progress and hides archived goals", async () => {
    goalService.getGoalsWithProgress.mockResolvedValue([bike(), bike({ id: otherId, name: "Old", status: "ARCHIVED" })])
    const text = await handleIntent({ intent: "GET_GOALS", scope: "ACTIVE" }, { userId, message, aiEnabled: true })
    expect(text).toContain("Bike")
    expect(text).toContain("30%")
    expect(text).toContain("₹1,40,000 remaining")
    expect(text).not.toContain("Old")
  })

  it("shows progress from the service and does not use another user's goal id", async () => {
    goalService.getGoalsWithProgress.mockResolvedValue([])
    const missing = await handleIntent({ intent: "GET_GOAL_PROGRESS", goalId: otherGoalId }, { userId, message, aiEnabled: true })
    expect(missing).toContain("couldn't find")
    expect(goalContributionService.getGoalProgress).not.toHaveBeenCalled()

    goalService.getGoalsWithProgress.mockResolvedValue([bike()])
    const text = await handleIntent({ intent: "GET_GOAL_PROGRESS", goalName: "Bike" }, { userId, message, aiEnabled: true })
    expect(text).toContain("30% complete")
    expect(text).toContain("₹1,40,000 remaining")
  })

  it("adds a contribution and prints the service progress", async () => {
    const text = await handleIntent({ intent: "CREATE_GOAL_CONTRIBUTION", goalName: "Bike", amount: "20000" }, { userId, message, aiEnabled: true })
    expect(goalContributionService.createContribution).toHaveBeenCalledWith(expect.objectContaining({ userId, goalId, amount: "20000" }))
    expect(text).toContain("Added ₹20,000")
    expect(text).toContain("40% complete")
    expect(text).toContain("₹1,20,000 remaining")
  })

  it("asks when a contribution amount or goal is missing", async () => {
    const amount = await handleIntent({ intent: "CREATE_GOAL_CONTRIBUTION", goalName: "Bike", amount: null }, { userId, message, aiEnabled: true })
    expect(amount).toContain("How much did you save")
    const both = await handleIntent({ intent: "CREATE_GOAL_CONTRIBUTION", goalName: null, amount: null }, { userId, message, aiEnabled: true })
    expect(both).toContain("Which goal")
    expect(goalContributionService.createContribution).not.toHaveBeenCalled()
  })

  it("disambiguates two bike goals and resolves 1, 2, and cancel", async () => {
    goalService.getGoalsWithProgress.mockResolvedValue([bike(), bike({ id: otherId, name: "Bike Upgrade" })])
    const prompt = await handleIntent({ intent: "CREATE_GOAL_CONTRIBUTION", goalName: "Bike", amount: "10000" }, { userId, message, aiEnabled: true })
    expect(prompt).toContain("1. Bike")
    expect(prompt).toContain("2. Bike Upgrade")
    expect(goalContributionService.createContribution).not.toHaveBeenCalled()

    pendingActionService.getActiveGoal.mockImplementation(async (_user: string, _chat: string, type: string) =>
      type === "GOAL_CONTRIBUTION_DISAMBIGUATION"
        ? { payload: { candidateIds: [goalId, otherId], amount: "10000", note: null } }
        : null,
    )
    await applyPendingGoalChoice(userId, "42", "1")
    expect(goalContributionService.createContribution).toHaveBeenCalledWith(expect.objectContaining({ goalId }))

    goalContributionService.createContribution.mockClear()
    await applyPendingGoalChoice(userId, "42", "the second one")
    expect(goalContributionService.createContribution).toHaveBeenCalledWith(expect.objectContaining({ goalId: otherId }))

    const invalid = await applyPendingGoalChoice(userId, "42", "9")
    expect(invalid).toContain("Please reply with a number")

    const cancelled = await applyPendingGoalChoice(userId, "42", "cancel")
    expect(cancelled).toBe("Cancelled.")
    expect(pendingActionService.clearGoal).toHaveBeenCalled()
  })

  it("drops an expired choice and replaces a pending action with a new request", async () => {
    pendingActionService.getActiveGoal.mockResolvedValue(null)
    expect(await applyPendingGoalChoice(userId, "42", "1")).toBeNull()

    pendingActionService.getActiveGoal.mockResolvedValue({ payload: { candidateIds: [goalId], operation: "GET_GOAL" } })
    expect(await applyPendingGoalChoice(userId, "42", "Show my goals")).toBeNull()
    expect(pendingActionService.clearGoal).toHaveBeenCalled()
  })

  it("lists and deletes a contribution using service progress", async () => {
    const listed = await handleIntent({ intent: "GET_GOAL_CONTRIBUTIONS", goalName: "Bike" }, { userId, message, aiEnabled: true })
    expect(listed).toContain("September savings")
    expect(listed).toContain("₹20,000")

    const removed = await handleIntent({ intent: "DELETE_GOAL_CONTRIBUTION", goalName: "Bike", contributionId, amount: null, latest: null }, { userId, message, aiEnabled: true })
    expect(goalContributionService.deleteContribution).toHaveBeenCalledWith(userId, goalId, contributionId)
    expect(removed).toContain("Removed")
    expect(removed).toContain("40% complete")
  })

  it("updates and deletes only the current user's goal", async () => {
    await handleIntent({ intent: "UPDATE_GOAL", goalName: "Bike", changes: { status: "COMPLETED" } }, { userId, message, aiEnabled: true })
    expect(goalService.updateGoal).toHaveBeenCalledWith(userId, goalId, expect.objectContaining({ status: "COMPLETED" }))

    goalService.deleteGoal.mockResolvedValue(true)
    const deleted = await handleIntent({ intent: "DELETE_GOAL", goalName: "Bike" }, { userId, message, aiEnabled: true })
    expect(deleted).toContain("Deleted your Bike goal.")
    expect(goalService.deleteGoal).toHaveBeenCalledWith(userId, goalId)
  })

  it("routes slash commands without the model", async () => {
    const parse = vi.fn()
    expect(await resolveIntent("/goals", parse)).toEqual({ intent: "GET_GOALS", scope: "ACTIVE" })
    expect(await resolveIntent("/goal Bike", parse)).toEqual({ intent: "GET_GOAL", goalName: "Bike" })
    expect(await resolveIntent("/goal progress Bike", parse)).toEqual({ intent: "GET_GOAL_PROGRESS", goalName: "Bike" })
    expect(await resolveIntent("/goal contributions Bike", parse)).toEqual({ intent: "GET_GOAL_CONTRIBUTIONS", goalName: "Bike" })
    expect(parse).not.toHaveBeenCalled()
  })

  it("uses the saved language", async () => {
    preferencesService.find.mockResolvedValue({ language: "HINGLISH" })
    const text = await handleIntent({ intent: "CREATE_GOAL", language: "ENGLISH", goal: { name: null, targetAmount: "200000" } }, { userId, message, aiEnabled: true })
    expect(text).toContain("kis cheez")
  })

  it("asks for an amount when a new goal has no target, and ignores an unrelated follow-up", async () => {
    const phrases = [
      "set my goal to buy a car",
      "set my goal for a car",
      "I want my goal to be buying a car",
      "make my goal buying a car",
    ]

    for (const phrase of phrases) {
      vi.clearAllMocks()
      preferencesService.find.mockResolvedValue({ language: "ENGLISH" })
      pendingActionService.getActiveGoal.mockResolvedValue(null)
      goalService.createGoal.mockResolvedValue(bike({ name: "Car", targetAmount: "200000.00", contributedAmount: undefined }))

      const asked = await handleIntent(await parseGoal(phrase), context(phrase))
      expect(asked).toContain("How much do you want to save for Car?")
      expect(asked).not.toContain("Kya change karna hai")
      expect(pendingActionService.saveGoal).toHaveBeenCalledWith(expect.objectContaining({
        type: "GOAL_CREATE",
        payload: expect.objectContaining({ goalName: "Car", missingField: "targetAmount" }),
      }))
      expect(goalService.createGoal).not.toHaveBeenCalled()
      expect(goalService.updateGoal).not.toHaveBeenCalled()
    }

    pendingActionService.getActiveGoal.mockImplementation(async (_user: string, _chat: string, type: string) => {
      if (type !== "GOAL_CREATE") return null
      return { payload: { goalName: "Car", missingField: "targetAmount", currency: "INR", targetDate: null } }
    })

    for (const noise of ["canvas", "hello", "thanks"]) {
      goalService.createGoal.mockClear()
      goalService.updateGoal.mockClear()
      const ignored = await applyPendingGoalChoice(userId, "42", noise)
      expect(ignored).toBeNull()
      expect(goalService.createGoal).not.toHaveBeenCalled()
      expect(goalService.updateGoal).not.toHaveBeenCalled()
      const fresh = await handleIntent(await parseGoal(noise), context(noise))
      expect(fresh).not.toContain("Goal created")
      expect(goalService.createGoal).not.toHaveBeenCalled()
      expect(goalService.updateGoal).not.toHaveBeenCalled()
    }

    pendingActionService.getActiveGoal.mockImplementation(async (_user: string, _chat: string, type: string) => {
      if (type !== "GOAL_CREATE") return null
      return { payload: { goalName: "Car", missingField: "targetAmount", currency: "INR", targetDate: null } }
    })
    const created = await applyPendingGoalChoice(userId, "42", "2 lakh")
    expect(created).toContain("Goal created")
    expect(created).toContain("Car")
    expect(goalService.createGoal).toHaveBeenCalledWith(expect.objectContaining({
      userId,
      name: "Car",
      targetAmount: "200000",
    }))
    expect(goalService.updateGoal).not.toHaveBeenCalled()
  })

  it("asks which goal to update without storing a pending change", async () => {
    const asked = await handleIntent(await parseGoal("change my goal to buy a car"), context("change my goal to buy a car"))
    expect(asked).toBe("Which goal do you want to update? For example: 'Update my car goal to 5 lakh'.")
    expect(asked).not.toContain("Kya change karna hai")
    expect(pendingActionService.saveGoal).not.toHaveBeenCalled()
    expect(goalService.createGoal).not.toHaveBeenCalled()
    expect(goalService.updateGoal).not.toHaveBeenCalled()

    expect(await applyPendingGoalChoice(userId, "42", "canvas")).toBeNull()
    const fresh = await handleIntent(await parseGoal("canvas"), context("canvas"))
    expect(fresh).not.toContain("Goal created")
    expect(goalService.createGoal).not.toHaveBeenCalled()
    expect(goalService.updateGoal).not.toHaveBeenCalled()
  })

  it("still updates a named car goal to 5 lakh", async () => {
    const car = bike({ id: otherId, name: "Car", targetAmount: "200000.00" })
    goalService.getGoalsWithProgress.mockResolvedValue([car])
    goalService.getGoalById.mockResolvedValue(car)
    goalService.updateGoal.mockResolvedValue({ ...car, targetAmount: "500000.00" })
    goalService.getGoalWithProgress.mockResolvedValue({ ...car, targetAmount: "500000.00", remainingAmount: "500000.00" })

    const text = await handleIntent(await parseGoal("Update my car goal to 5 lakh"), context("Update my car goal to 5 lakh"))
    expect(goalService.updateGoal).toHaveBeenCalledWith(userId, otherId, expect.objectContaining({ targetAmount: "500000" }))
    expect(goalService.createGoal).not.toHaveBeenCalled()
    expect(pendingActionService.saveGoal).not.toHaveBeenCalled()
    expect(text).toContain("Car")
    expect(text).toContain("₹5,00,000")
  })
})

function context(text: string) {
  return { userId, message: { ...message, text }, aiEnabled: true }
}

async function parseGoal(text: string) {
  const provider: AIProvider = { name: "fake", complete: async () => JSON.stringify({ intent: "UNKNOWN" }) }
  return resolveIntent(text, (value) => new AIService(provider).parseFinancialIntent(value))
}
