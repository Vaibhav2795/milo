import { beforeEach, describe, expect, it, vi } from "vitest"

import { withSessionCookie } from "./with-session.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b8e1c2d3-4f56-4789-a012-3456789abcde"
const goalId = "11111111-1111-4111-8111-111111111111"

const { goalService } = vi.hoisted(() => ({
  goalService: {
    getGoals: vi.fn(),
    getGoalsWithProgress: vi.fn(),
    getGoalsSummary: vi.fn(),
    getGoalById: vi.fn(),
    getGoalWithProgress: vi.fn(),
    createGoal: vi.fn(),
    updateGoal: vi.fn(),
    deleteGoal: vi.fn(),
  },
}))

const { goalContributionService } = vi.hoisted(() => ({
  goalContributionService: {
    listContributions: vi.fn(),
    getGoalProgress: vi.fn(),
    getContribution: vi.fn(),
    createContribution: vi.fn(),
    deleteContribution: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  goalService,
  goalContributionService,
  transactionService: {},
  financialService: {},
  userService: {},
  categoryService: {},
  budgetService: {},
  telegramUpdateRepository: {},
  sessionService: {
    resolveAuthenticatedUser: async (token: string) =>
      token === "test-session"
        ? { id: "ac76ac05-412e-423f-8c9e-362df136c86e", email: "user@example.com" }
        : null,
  },
  chatMessageRepository: {},
}))

vi.mock("../src/modules/telegram/telegram.webhook.js", () => ({
  telegramWebhook: vi.fn(async (_request: unknown, reply: { status: (code: number) => { send: (body: unknown) => unknown } }) =>
    reply.status(200).send({ ok: true }),
  ),
  createTelegramWebhook: vi.fn(),
}))

vi.mock("../src/db/prisma.js", () => ({
  prisma: {},
}))

const goal = {
  id: goalId,
  userId,
  name: "Bike",
  targetAmount: "200000.00",
  currency: "INR",
  targetDate: "2027-03-31T00:00:00.000Z",
  status: "ACTIVE",
}

describe("goal routes", () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>

  async function buildTestApp() {
    const { buildApp } = await import("../src/app.js")
    const instance = buildApp()
    await instance.ready()
    return withSessionCookie(instance)
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    app = await buildTestApp()
  })

  it("returns active totals and goal counts", async () => {
    goalService.getGoalsSummary.mockResolvedValue({
      totalTargetAmount: "200000.00",
      totalContributedAmount: "25000.00",
      completedGoalCount: 1,
      activeGoalCount: 2,
    })

    const response = await app.inject({
      method: "GET",
      url: `/api/goals/summary?userId=${userId}`,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json().data.activeGoalCount).toBe(2)
    expect(goalService.getGoalsSummary).toHaveBeenCalledWith(userId)
  })

  it("lists goals for the user", async () => {
    goalService.getGoalsWithProgress.mockResolvedValue([goal])

    const response = await app.inject({
      method: "GET",
      url: `/api/goals?userId=${userId}&status=ACTIVE`,
    })

    expect(response.statusCode).toBe(200)
    expect(goalService.getGoalsWithProgress).toHaveBeenCalledWith({
      userId,
      status: "ACTIVE",
    })
    expect(response.json()).toEqual({ data: [goal] })
  })

  it("creates a goal", async () => {
    goalService.createGoal.mockResolvedValue(goal)

    const response = await app.inject({
      method: "POST",
      url: `/api/goals?userId=${userId}`,
      payload: {
        name: "Bike",
        targetAmount: "200000",
        currency: "INR",
        targetDate: "2027-03-31",
      },
    })

    expect(response.statusCode).toBe(201)
    expect(goalService.createGoal).toHaveBeenCalledWith({
      userId,
      name: "Bike",
      targetAmount: "200000",
      currency: "INR",
      targetDate: new Date("2027-03-31T00:00:00.000Z"),
      status: undefined,
    })
  })

  it("returns one goal and 404 when it is missing", async () => {
    goalService.getGoalWithProgress.mockResolvedValueOnce(goal).mockResolvedValueOnce(null)

    const found = await app.inject({
      method: "GET",
      url: `/api/goals/${goalId}?userId=${userId}`,
    })
    const missing = await app.inject({
      method: "GET",
      url: `/api/goals/${goalId}?userId=${otherUserId}`,
    })

    expect(found.statusCode).toBe(200)
    expect(missing.statusCode).toBe(404)
    expect(goalService.getGoalWithProgress).toHaveBeenLastCalledWith(userId, goalId)
  })

  it("updates a goal and rejects a bad body", async () => {
    goalService.updateGoal.mockResolvedValue({ ...goal, targetAmount: "250000.00" })

    const updated = await app.inject({
      method: "PATCH",
      url: `/api/goals/${goalId}?userId=${userId}`,
      payload: { targetAmount: "250000" },
    })
    const invalid = await app.inject({
      method: "PATCH",
      url: `/api/goals/${goalId}?userId=${userId}`,
      payload: { targetAmount: "-5" },
    })

    expect(updated.statusCode).toBe(200)
    expect(invalid.statusCode).toBe(400)
  })

  it("deletes a goal and hides another user's goal", async () => {
    goalService.deleteGoal.mockResolvedValueOnce(true).mockResolvedValueOnce(false)

    const deleted = await app.inject({
      method: "DELETE",
      url: `/api/goals/${goalId}?userId=${userId}`,
    })
    const hidden = await app.inject({
      method: "DELETE",
      url: `/api/goals/${goalId}?userId=${otherUserId}`,
    })

    expect(deleted.statusCode).toBe(204)
    expect(hidden.statusCode).toBe(404)
  })

  it("creates, lists, reads, and deletes a contribution", async () => {
    const contributionId = "22222222-2222-4222-8222-222222222222"
    const contribution = { id: contributionId, goalId, userId, amount: "25000.00" }
    goalContributionService.createContribution.mockResolvedValue(contribution)
    goalContributionService.listContributions.mockResolvedValue([contribution])
    goalContributionService.getContribution.mockResolvedValue(contribution)
    goalContributionService.getGoalProgress.mockResolvedValue({
      goalId,
      targetAmount: "200000.00",
      contributedAmount: "25000.00",
      remainingAmount: "175000.00",
      progressPercentage: 12.5,
    })
    goalContributionService.deleteContribution.mockResolvedValue(true)

    const created = await app.inject({
      method: "POST",
      url: `/api/goals/${goalId}/contributions?userId=${userId}`,
      payload: { amount: "25000", note: "March savings" },
    })
    const listed = await app.inject({
      method: "GET",
      url: `/api/goals/${goalId}/contributions?userId=${userId}`,
    })
    const progress = await app.inject({
      method: "GET",
      url: `/api/goals/${goalId}/progress?userId=${userId}`,
    })
    const one = await app.inject({
      method: "GET",
      url: `/api/goals/${goalId}/contributions/${contributionId}?userId=${userId}`,
    })
    const removed = await app.inject({
      method: "DELETE",
      url: `/api/goals/${goalId}/contributions/${contributionId}?userId=${userId}`,
    })

    expect(created.statusCode).toBe(201)
    expect(listed.statusCode).toBe(200)
    expect(progress.json().data.progressPercentage).toBe(12.5)
    expect(one.statusCode).toBe(200)
    expect(removed.statusCode).toBe(204)
  })

  it("returns 400 for a bad contribution and 404 for another user's goal", async () => {
    goalContributionService.listContributions.mockResolvedValue(null)
    goalContributionService.getContribution.mockResolvedValue(null)

    const invalid = await app.inject({
      method: "POST",
      url: `/api/goals/${goalId}/contributions?userId=${userId}`,
      payload: { amount: "0" },
    })
    const missing = await app.inject({
      method: "GET",
      url: `/api/goals/${goalId}/contributions?userId=${otherUserId}`,
    })
    const hidden = await app.inject({
      method: "GET",
      url: `/api/goals/${goalId}/contributions/22222222-2222-4222-8222-222222222222?userId=${otherUserId}`,
    })

    expect(invalid.statusCode).toBe(400)
    expect(missing.statusCode).toBe(404)
    expect(hidden.statusCode).toBe(404)
  })
})
