import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import TransactionDetail, { describeChange } from "./TransactionDetail"

const deleteTransaction = vi.fn()
const updateTransaction = vi.fn()
const record = vi.hoisted(() => ({ rawInput: null as string | null, source: "WEB" }))

vi.mock("../../api/transactions", () => ({
  getTransaction: () =>
    Promise.resolve({
      data: {
        id: "tx-1",
        type: "EXPENSE",
        amount: "450",
        merchant: "Swiggy",
        description: null,
        transactionDate: "2026-12-01T00:00:00.000Z",
        category: null,
        categoryId: null,
        rawInput: record.rawInput,
        source: record.source,
      },
    }),
  updateTransaction: (...args: unknown[]) => updateTransaction(...args),
  deleteTransaction: (...args: unknown[]) => deleteTransaction(...args),
}))

describe("TransactionDetail delete", () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it("asks before deleting and lets the user keep the transaction", async () => {
    const onChanged = vi.fn()
    render(<TransactionDetail transactionId='tx-1' categories={[]} onClose={vi.fn()} onChanged={onChanged} />)
    await userEvent.click(await screen.findByRole("button", { name: "Delete transaction" }))
    expect(deleteTransaction).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole("button", { name: "Keep it" }))
    expect(screen.getByRole("button", { name: "Delete transaction" })).toBeTruthy()
    expect(deleteTransaction).not.toHaveBeenCalled()
  })

  it("deletes only after confirming", async () => {
    deleteTransaction.mockResolvedValue(undefined)
    const onChanged = vi.fn()
    const onClose = vi.fn()
    render(<TransactionDetail transactionId='tx-1' categories={[]} onClose={onClose} onChanged={onChanged} />)
    await userEvent.click(await screen.findByRole("button", { name: "Delete transaction" }))
    await userEvent.click(screen.getByRole("button", { name: "Delete" }))
    expect(deleteTransaction).toHaveBeenCalledWith("tx-1")
    expect(onChanged).toHaveBeenCalledWith("Transaction deleted")
    expect(onClose).toHaveBeenCalled()
  })

  it("closes on Escape", async () => {
    const onClose = vi.fn()
    render(<TransactionDetail transactionId='tx-1' categories={[]} onClose={onClose} onChanged={vi.fn()} />)
    await screen.findByRole("dialog")
    await userEvent.keyboard("{Escape}")
    expect(onClose).toHaveBeenCalled()
  })

  afterEach(() => {
    record.rawInput = null
    record.source = "WEB"
  })

  const categories = [
    { id: "cat-food", name: "Food", slug: "food", icon: null },
    { id: "cat-shopping", name: "Shopping", slug: "shopping", icon: null },
  ]

  it("says Done until something changes, then saves only what's shown", async () => {
    const onClose = vi.fn()
    const onChanged = vi.fn()
    // As the server answers: the saved transaction, here without its category filled in.
    updateTransaction.mockResolvedValue({
      data: { id: "tx-1", type: "EXPENSE", amount: "450", merchant: "Swiggy", transactionDate: "2026-12-01T00:00:00.000Z", categoryId: "cat-shopping", category: null },
    })
    render(<TransactionDetail transactionId='tx-1' categories={categories} onClose={onClose} onChanged={onChanged} />)
    expect(await screen.findByRole("heading", { name: "Swiggy" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Done" })).toBeTruthy()

    await userEvent.click(screen.getByRole("button", { name: /Category/ }))
    await userEvent.click(screen.getByRole("radio", { name: "Shopping" }))
    expect(screen.getByText(/^Shopping · /)).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }))
    expect(updateTransaction).toHaveBeenCalledWith("tx-1", expect.objectContaining({ categoryId: "cat-shopping", amount: "450", merchant: "Swiggy" }))
    // Says what changed, and hands back the saved transaction so lists can show it.
    expect(onChanged).toHaveBeenCalledWith(
      "Swiggy moved to Shopping",
      expect.objectContaining({ id: "tx-1", category: expect.objectContaining({ name: "Shopping" }) }),
    )
  })

  it("flags a bad amount where it's typed, and doesn't save it", async () => {
    render(<TransactionDetail transactionId='tx-1' categories={categories} onClose={vi.fn()} onChanged={vi.fn()} />)
    const amount = await screen.findByRole("textbox", { name: /Amount/ })
    await userEvent.clear(amount)
    await userEvent.type(amount, "0")
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }))
    expect(screen.getByRole("alert").textContent).toMatch(/above zero/)
    expect(updateTransaction).not.toHaveBeenCalled()
  })

  it("says where it came from, and shows the bank SMS it was read from", async () => {
    record.rawInput = "Sent Rs.450.00 From HDFC Bank A/C *2972 To SWIGGY On 05/12/26 Ref 775212008412"
    render(<TransactionDetail transactionId='tx-1' categories={categories} onClose={vi.fn()} onChanged={vi.fn()} />)
    expect(await screen.findByText("From a bank SMS")).toBeTruthy()
    expect(screen.getByText("Original message")).toBeTruthy()
    expect(screen.getByText(/Ref 775212008412/)).toBeTruthy()
  })
})

describe("describeChange", () => {
  const before = { merchant: "Chai", amount: "30", category: { name: "Other" } } as never
  it("says what changed, most telling first", () => {
    expect(describeChange(before, { merchant: "Chai", amount: "123", category: { name: "Food" } } as never)).toBe("Chai: ₹30 → ₹123")
    expect(describeChange(before, { merchant: "Chai", amount: "30", category: { name: "Food" } } as never)).toBe("Chai moved to Food")
    expect(describeChange(before, { merchant: "Chai Point", amount: "30", category: { name: "Other" } } as never)).toBe("Renamed to Chai Point")
    expect(describeChange(before, { merchant: "Chai", amount: "30", category: { name: "Other" } } as never)).toBe("Chai updated")
  })
})
