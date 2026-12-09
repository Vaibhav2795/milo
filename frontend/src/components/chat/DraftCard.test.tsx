import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { Draft } from "../../types/chat"
import { DraftCard } from "./DraftCard"

vi.mock("../../hooks/useCategories", () => ({
  useCategories: () => ({ categories: [] }),
  loadCategories: vi.fn(async () => {}),
}))

vi.mock("../../api/recurring", () => ({
  updateRecurringTransaction: vi.fn(),
  deleteRecurringTransaction: vi.fn(),
}))

const carEmi = {
  id: "draft-1",
  kind: "CREATE_RECURRING",
  status: "CONFIRMED",
  transactionId: null,
  english: "Add a monthly car EMI of 24020",
  undoable: true,
  recurring: {
    type: "EXPENSE",
    amount: "24020",
    merchant: "Car EMI",
    categoryId: null,
    category: "EMI",
    frequency: "MONTHLY",
    startDate: "2026-12-09T06:30:00.000Z",
  },
  result: {
    id: "rec-1",
    type: "EXPENSE",
    amount: "24020",
    merchant: "Car EMI",
    category: "EMI",
    frequency: "MONTHLY",
    nextRunDate: "2026-12-09T06:30:00.000Z",
    isActive: true,
  },
} as unknown as Draft

describe("A saved repeating payment", () => {
  afterEach(cleanup)

  it("opens to edit from its card, like one in a list", async () => {
    render(<DraftCard draft={carEmi} categories={[]} onChange={vi.fn()} />)

    expect(screen.getByText("Car EMI")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy()

    await userEvent.click(screen.getByRole("button", { name: "Edit" }))

    const sheet = screen.getByRole("dialog")
    expect((within(sheet).getByLabelText("Paid to") as HTMLInputElement).value).toBe("Car EMI")
    expect((within(sheet).getByLabelText(/Amount/) as HTMLInputElement).value).toBe("24020")
  })
})
