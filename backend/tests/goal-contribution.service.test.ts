import { beforeEach, describe, expect, it, vi } from "vitest"

import { Prisma } from "../src/generated/prisma/client.js"
import type { PrismaClient } from "../src/generated/prisma/client.js"
import { GoalContributionRepository } from "../src/modules/goals/goal-contribution.repository.js"
import { GoalContributionService, goalProgress } from "../src/modules/goals/goal-contribution.service.js"
import { GoalContributionValidationError } from "../src/modules/goals/goal-contribution.validation.js"
import { GoalRepository } from "../src/modules/goals/goal.repository.js"
import { GoalService } from "../src/modules/goals/goal.service.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b8e1c2d3-4f56-4789-a012-3456789abcde"
const goalId = "11111111-1111-4111-8111-111111111111"
const contributionId = "22222222-2222-4222-8222-222222222222"

function savedGoal() {
  return {
    id: goalId,
    userId,
    name: "Go to Vietnam",
    targetAmount: new Prisma.Decimal("200000.00"),
    currency: "INR",
    targetDate: new Date("2027-01-15T00:00:00.000Z"),
    status: "ACTIVE" as const,
    createdAt: new Date("2026-09-01T00:00:00.000Z"),
    updatedAt: new Date("2026-09-01T00:00:00.000Z"),
  }
}

describe("goal progress", () => {
  const goal = savedGoal()

  it("is zero when nothing has been contributed", () => {
    expect(goalProgress(goal, new Prisma.Decimal(0))).toMatchObject({
      contributedAmount: "0.00",
      remainingAmount: "200000.00",
      progressPercentage: 0,
      status: "ACTIVE",
    })
  })

  it("derives one contribution and then a second", () => {
    expect(goalProgress(goal, new Prisma.Decimal("25000.00"))).toMatchObject({
      targetAmount: "200000.00",
      contributedAmount: "25000.00",
      remainingAmount: "175000.00",
      progressPercentage: 12.5,
    })
    expect(goalProgress(goal, new Prisma.Decimal("50000.00"))).toMatchObject({
      contributedAmount: "50000.00",
      remainingAmount: "150000.00",
      progressPercentage: 25,
    })
  })

  it("caps progress at 100 and never returns a negative remainder", () => {
    expect(goalProgress(goal, new Prisma.Decimal("200000.00")).progressPercentage).toBe(100)
    const over = goalProgress(goal, new Prisma.Decimal("250000.50"))
    expect(over.contributedAmount).toBe("250000.50")
    expect(over.remainingAmount).toBe("0.00")
    expect(over.progressPercentage).toBe(100)
    expect(over.status).toBe("ACTIVE")
    expect(goal.targetAmount.toFixed(2)).toBe("200000.00")
  })
})

describe("GoalContributionService", () => {
  let goalFindFirst: ReturnType<typeof vi.fn>
  let create: ReturnType<typeof vi.fn>
  let findFirst: ReturnType<typeof vi.fn>
  let findMany: ReturnType<typeof vi.fn>
  let aggregate: ReturnType<typeof vi.fn>
  let deleteMany: ReturnType<typeof vi.fn>
  let service: GoalContributionService

  beforeEach(() => {
    goalFindFirst = vi.fn().mockResolvedValue(savedGoal())
    create = vi.fn().mockResolvedValue({ id: contributionId })
    findFirst = vi.fn()
    findMany = vi.fn().mockResolvedValue([])
    aggregate = vi.fn().mockResolvedValue({ _sum: { amount: new Prisma.Decimal("25000.00") } })
    deleteMany = vi.fn().mockResolvedValue({ count: 1 })
    const prisma = {
      goal: { findFirst: goalFindFirst },
      goalContribution: { create, findFirst, findMany, aggregate, deleteMany },
    } as unknown as PrismaClient
    service = new GoalContributionService(
      new GoalContributionRepository(prisma),
      new GoalRepository(prisma),
    )
  })

  it("creates a positive INR contribution with an optional note and date", async () => {
    const date = new Date("2026-03-01T00:00:00.000Z")

    await service.createContribution({
      userId,
      goalId,
      amount: "25000",
      note: "  March savings  ",
      contributionDate: date,
    })

    const data = create.mock.calls[0]?.[0].data
    expect(data.amount.toFixed(2)).toBe("25000.00")
    expect(data.currency).toBe("INR")

    await service.createContribution({
      userId,
      goalId,
      amount: "10",
      currency: "usd",
    })

    expect(create.mock.calls[1]?.[0].data.currency).toBe("USD")
    expect(data.note).toBe("March savings")
    expect(data.contributionDate).toEqual(date)
    expect(data.userId).toBe(userId)
  })

  it("rejects zero, negative, and imprecise amounts", async () => {
    await expect(service.createContribution({ userId, goalId, amount: "0" })).rejects.toBeInstanceOf(
      GoalContributionValidationError,
    )
    await expect(service.createContribution({ userId, goalId, amount: "-10" })).rejects.toThrow(
      "greater than zero",
    )
    await expect(
      service.createContribution({ userId, goalId, amount: "10.999" }),
    ).rejects.toThrow("Invalid contribution amount")
  })

  it("turns a blank note into null", async () => {
    await service.createContribution({ userId, goalId, amount: "1.50", note: "   " })

    expect(create.mock.calls[0]?.[0].data.note).toBeNull()
    expect(create.mock.calls[0]?.[0].data.amount.toFixed(2)).toBe("1.50")
  })

  it("lists and deletes only the user's contribution on that goal", async () => {
    findMany.mockResolvedValue([{ id: contributionId, goalId, userId }])
    findFirst.mockResolvedValue({ id: contributionId, goalId, userId })

    await service.listContributions(userId, goalId)
    await expect(service.deleteContribution(userId, goalId, contributionId)).resolves.toBe(true)

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId, goalId } }),
    )
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: contributionId, userId } })
  })

  it("rejects another user's goal and another user's contribution", async () => {
    goalFindFirst.mockResolvedValue(null)
    findFirst.mockResolvedValue(null)

    await expect(
      service.createContribution({ userId: otherUserId, goalId, amount: "10" }),
    ).resolves.toBeNull()
    await expect(service.listContributions(otherUserId, goalId)).resolves.toBeNull()
    await expect(
      service.getContribution(otherUserId, goalId, contributionId),
    ).resolves.toBeNull()
    await expect(
      service.deleteContribution(otherUserId, goalId, contributionId),
    ).resolves.toBe(false)
    expect(create).not.toHaveBeenCalled()
    expect(deleteMany).not.toHaveBeenCalled()
  })

  it("does not change goal status when progress is calculated", async () => {
    const progress = await service.getGoalProgress(userId, goalId)

    expect(progress?.status).toBe("ACTIVE")
    expect(progress?.contributedAmount).toBe("25000.00")
    expect(progress?.progressPercentage).toBe(12.5)
  })
})

describe("goals with progress", () => {
  it("attaches derived progress without writing it onto the goal", async () => {
    const findMany = vi.fn().mockResolvedValue([savedGoal()])
    const groupBy = vi.fn().mockResolvedValue([
      { goalId, _sum: { amount: new Prisma.Decimal("50000.00") } },
    ])
    const prisma = {
      goal: { findMany, findFirst: vi.fn() },
      goalContribution: { groupBy },
    } as unknown as PrismaClient
    const contributions = new GoalContributionService(
      new GoalContributionRepository(prisma),
      new GoalRepository(prisma),
    )
    const goals = new GoalService(new GoalRepository(prisma), contributions)

    const result = await goals.getGoalsWithProgress({ userId })

    expect(result[0]?.contributedAmount).toBe("50000.00")
    expect(result[0]?.remainingAmount).toBe("150000.00")
    expect(result[0]?.progressPercentage).toBe(25)
    expect(result[0]?.status).toBe("ACTIVE")
    expect(groupBy.mock.calls[0]?.[0].where.userId).toBe(userId)
  })

  it("sums active goals and counts active and completed goals", async () => {
    const archived = { ...savedGoal(), id: "33333333-3333-4333-8333-333333333333", status: "ARCHIVED" as const }
    const completed = {
      ...savedGoal(),
      id: "44444444-4444-4444-8444-444444444444",
      status: "COMPLETED" as const,
      targetAmount: new Prisma.Decimal("10.10"),
    }
    const second = {
      ...savedGoal(),
      id: "55555555-5555-4555-8555-555555555555",
      targetAmount: new Prisma.Decimal("0.20"),
    }
    const findMany = vi.fn().mockResolvedValue([savedGoal(), second, completed, archived])
    const groupBy = vi.fn().mockResolvedValue([
      { goalId, _sum: { amount: new Prisma.Decimal("100.10") } },
      { goalId: second.id, _sum: { amount: new Prisma.Decimal("0.20") } },
    ])
    const prisma = {
      goal: { findMany },
      goalContribution: { groupBy },
    } as unknown as PrismaClient
    const goals = new GoalService(
      new GoalRepository(prisma),
      new GoalContributionService(new GoalContributionRepository(prisma), new GoalRepository(prisma)),
    )

    await expect(goals.getGoalsSummary(userId)).resolves.toEqual({
      totalTargetAmount: "200000.20",
      totalContributedAmount: "100.30",
      completedGoalCount: 1,
      activeGoalCount: 2,
    })
  })
})
