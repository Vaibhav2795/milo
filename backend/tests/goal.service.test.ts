import { beforeEach, describe, expect, it, vi } from "vitest"

import { Prisma } from "../src/generated/prisma/client.js"
import type { PrismaClient } from "../src/generated/prisma/client.js"
import { GoalRepository } from "../src/modules/goals/goal.repository.js"
import { createGoalSchema, updateGoalSchema } from "../src/modules/goals/goal.schemas.js"
import { GoalService } from "../src/modules/goals/goal.service.js"
import { GoalValidationError } from "../src/modules/goals/goal.validation.js"

const userId = "ac76ac05-412e-423f-8c9e-362df136c86e"
const otherUserId = "b8e1c2d3-4f56-4789-a012-3456789abcde"
const goalId = "11111111-1111-4111-8111-111111111111"

function goal(overrides: Record<string, unknown> = {}) {
  return {
    id: goalId,
    userId,
    name: "Bike",
    targetAmount: new Prisma.Decimal("200000.00"),
    currency: "INR",
    targetDate: new Date("2027-03-31T00:00:00.000Z"),
    status: "ACTIVE",
    createdAt: new Date("2026-09-01T00:00:00.000Z"),
    updatedAt: new Date("2026-09-01T00:00:00.000Z"),
    ...overrides,
  }
}

describe("GoalService", () => {
  let create: ReturnType<typeof vi.fn>
  let findMany: ReturnType<typeof vi.fn>
  let findFirst: ReturnType<typeof vi.fn>
  let updateMany: ReturnType<typeof vi.fn>
  let deleteMany: ReturnType<typeof vi.fn>
  let service: GoalService

  beforeEach(() => {
    create = vi.fn()
    findMany = vi.fn().mockResolvedValue([])
    findFirst = vi.fn().mockResolvedValue(null)
    updateMany = vi.fn().mockResolvedValue({ count: 1 })
    deleteMany = vi.fn().mockResolvedValue({ count: 1 })
    const prisma = {
      goal: { create, findMany, findFirst, updateMany, deleteMany },
    }
    service = new GoalService(new GoalRepository(prisma as unknown as PrismaClient))
  })

  it("creates a goal with a decimal amount, INR, and ACTIVE", async () => {
    create.mockResolvedValue(goal())

    const created = await service.createGoal({
      userId,
      name: " Bike ",
      targetAmount: "200000",
    })

    expect(create).toHaveBeenCalledWith({
      data: {
        userId,
        name: "Bike",
        targetAmount: expect.any(Prisma.Decimal),
        currency: "INR",
        targetDate: null,
        status: "ACTIVE",
      },
    })
    expect(create.mock.calls[0]?.[0].data.targetAmount.toFixed(2)).toBe("200000.00")
    expect(created.name).toBe("Bike")
  })

  it("preserves a supplied target date", async () => {
    create.mockResolvedValue(goal())

    await service.createGoal({
      userId,
      name: "Vietnam Trip",
      targetAmount: "100000.00",
      targetDate: new Date("2027-01-15T00:00:00.000Z"),
    })

    expect(create.mock.calls[0]?.[0].data.targetDate).toEqual(
      new Date("2027-01-15T00:00:00.000Z"),
    )
  })

  it.each([
    ["", "Name is required"],
    ["   ", "Name is required"],
    ["B".repeat(101), "100 characters"],
  ])("rejects name %j", async (name, message) => {
    await expect(
      service.createGoal({ userId, name, targetAmount: "200000" }),
    ).rejects.toThrow(message)
  })

  it.each(["0", "-1", "abc", "200000.555"])(
    "rejects target amount %s",
    async (targetAmount) => {
      await expect(
        service.createGoal({ userId, name: "Bike", targetAmount }),
      ).rejects.toBeInstanceOf(GoalValidationError)
    },
  )

  it("rejects an invalid currency and status", async () => {
    await expect(
      service.createGoal({ userId, name: "Bike", targetAmount: "1", currency: "rupee" }),
    ).rejects.toThrow("Currency")
    await expect(
      service.createGoal({
        userId,
        name: "Bike",
        targetAmount: "1",
        status: "PAUSED" as "ACTIVE",
      }),
    ).rejects.toThrow("Invalid status")
  })

  it("rejects an invalid target date", async () => {
    await expect(
      service.createGoal({
        userId,
        name: "Bike",
        targetAmount: "1",
        targetDate: new Date("not-a-date"),
      }),
    ).rejects.toThrow("Invalid target date")
  })

  it("lists only the requested user's goals and can filter status", async () => {
    await service.getGoals({ userId })
    await service.getGoals({ userId, status: "COMPLETED" })

    expect(findMany.mock.calls[0]?.[0].where).toEqual({ userId })
    expect(findMany.mock.calls[1]?.[0].where).toEqual({ userId, status: "COMPLETED" })
    expect(JSON.stringify(findMany.mock.calls[0]?.[0].where)).not.toContain(otherUserId)
    expect(findMany.mock.calls[0]?.[0].orderBy).toEqual([
      { targetDate: { sort: "asc", nulls: "last" } },
      { createdAt: "asc" },
    ])
  })

  it("does not return another user's goal", async () => {
    const result = await service.getGoalById(otherUserId, goalId)

    expect(findFirst).toHaveBeenCalledWith({
      where: { id: goalId, userId: otherUserId },
    })
    expect(result).toBeNull()
  })

  it("updates only the provided fields and can clear the date", async () => {
    findFirst.mockResolvedValue(goal())

    await service.updateGoal(userId, goalId, { name: "New Bike" })
    await service.updateGoal(userId, goalId, { targetAmount: "250000" })
    await service.updateGoal(userId, goalId, { currency: "usd" })
    await service.updateGoal(userId, goalId, { status: "ARCHIVED" })
    await service.updateGoal(userId, goalId, { targetDate: null })

    const data = updateMany.mock.calls.map((call) => call[0].data)
    expect(data[0]).toEqual({ name: "New Bike" })
    expect(data[1].targetAmount.toFixed(2)).toBe("250000.00")
    expect(data[2]).toEqual({ currency: "USD" })
    expect(data[3]).toEqual({ status: "ARCHIVED" })
    expect(data[4]).toEqual({ targetDate: null })
    expect(updateMany.mock.calls[0]?.[0].where).toEqual({ id: goalId, userId })
  })

  it("does not update or delete another user's goal", async () => {
    findFirst.mockResolvedValue(null)

    await expect(service.updateGoal(otherUserId, goalId, { name: "Nope" })).resolves.toBeNull()
    await expect(service.deleteGoal(otherUserId, goalId)).resolves.toBe(false)
    expect(updateMany).not.toHaveBeenCalled()
    expect(deleteMany).not.toHaveBeenCalled()
  })

  it("deletes the user's own goal", async () => {
    findFirst.mockResolvedValue(goal())

    await expect(service.deleteGoal(userId, goalId)).resolves.toBe(true)
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: goalId, userId } })
  })
})

describe("goal request schemas", () => {
  it("accepts a bike goal and an emergency fund without a date", () => {
    expect(
      createGoalSchema.safeParse({
        name: "Bike",
        targetAmount: "200000",
        currency: "inr",
        targetDate: "2027-03-31",
      }).success,
    ).toBe(true)
    expect(
      createGoalSchema.safeParse({
        name: "Emergency Fund",
        targetAmount: "500000",
      }).success,
    ).toBe(true)
  })

  it("rejects invalid create and update payloads", () => {
    expect(createGoalSchema.safeParse({ name: " ", targetAmount: "1" }).success).toBe(false)
    expect(createGoalSchema.safeParse({ name: "Bike", targetAmount: "1.999" }).success).toBe(
      false,
    )
    expect(createGoalSchema.safeParse({ name: "Bike", targetAmount: "1", targetDate: "March" }).success).toBe(
      false,
    )
    expect(updateGoalSchema.safeParse({}).success).toBe(false)
    expect(updateGoalSchema.safeParse({ status: "DONE" }).success).toBe(false)
    expect(updateGoalSchema.safeParse({ targetDate: null }).success).toBe(true)
  })
})
