import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { handleIntent } from "../src/modules/telegram/intent.handler.js"
import type { TelegramMessage } from "../src/modules/telegram/telegram.types.js"

const { financialService } = vi.hoisted(() => ({
  financialService: {
    getMonthlySummary: vi.fn(),
  },
}))

vi.mock("../src/modules/index.js", () => ({
  userService: {},
  transactionService: {},
  financialService,
  categoryService: {},
  preferencesService: {
    find: vi.fn().mockResolvedValue(null),
  },
}))

const message: TelegramMessage = {
  message_id: 42,
  date: 1_700_000_000,
  text: "/summary",
  from: {
    id: 123,
    is_bot: false,
    first_name: "Vaibhav",
  },
  chat: {
    id: 123,
    type: "private",
  },
}

describe("Telegram summary reply", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-15T00:00:00.000Z"))
    financialService.getMonthlySummary.mockReset()
    financialService.getMonthlySummary.mockResolvedValue({
      income: { toString: () => "50000" },
      expenses: { toString: () => "1200" },
      transfers: { toString: () => "500" },
      netSavings: { toString: () => "48800" },
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    [
      "ENGLISH",
      [
        "📊 September Summary",
        "",
        "💰 Income: ₹50,000",
        "💸 Expenses: ₹1,200",
        "↔️ Transfers: ₹500",
        "💵 Net Savings: ₹48,800",
      ].join("\n"),
    ],
    [
      "HINGLISH",
      [
        "📊 September ka Summary",
        "",
        "💰 Income: ₹50,000",
        "💸 Expenses: ₹1,200",
        "↔️ Transfers: ₹500",
        "💵 Net Savings: ₹48,800",
      ].join("\n"),
    ],
    [
      "HINDI",
      [
        "📊 सितंबर का सारांश",
        "",
        "💰 आय: ₹50,000",
        "💸 खर्च: ₹1,200",
        "↔️ ट्रांसफर: ₹500",
        "💵 बचत: ₹48,800",
      ].join("\n"),
    ],
  ] as const)("formats /summary in %s", async (language, reply) => {
    await expect(
      handleIntent(
        { intent: "GET_SUMMARY", language },
        { userId: "user-1", message, aiEnabled: true },
      ),
    ).resolves.toBe(reply)

    expect(financialService.getMonthlySummary).toHaveBeenCalledWith("user-1", 2026, 9)
  })
})
