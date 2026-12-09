import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { resetCategories } from "../../hooks/useCategories"
import { categoryGlyph, categoryTone } from "../../lib/transactionDisplay"
import { describeUsage, MyCategories } from "./MyCategories"

const api = vi.hoisted(() => ({
  listCategories: vi.fn(),
  createCategory: vi.fn(),
  renameCategory: vi.fn(),
  categoryUsage: vi.fn(),
  deleteCategory: vi.fn(),
}))
vi.mock("../../api/categories", () => api)
vi.mock("../../lib/refreshData", () => ({ refreshFinancialData: vi.fn() }))

const food = { id: "food", name: "Food", slug: "food", icon: null, glyph: null, tone: null, custom: false }
const gym = { id: "gym", name: "Gym", slug: "gym", icon: null, glyph: "dumbbell", tone: "teal", custom: true }

describe("Your categories", () => {
  beforeEach(() => {
    resetCategories()
    api.listCategories.mockResolvedValue({ data: [food, gym] })
  })
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it("lists only the user's own, with the icon Milo picked", async () => {
    render(<MyCategories />)
    const list = await screen.findByRole("list", { name: "Your categories" })
    expect(within(list).getByText("Gym")).toBeTruthy()
    expect(within(list).queryByText("Food")).toBeNull()
    expect(categoryGlyph("Gym")).toBe("dumbbell")
    expect(categoryTone("Gym")).toBe("teal")
  })

  it("adds one", async () => {
    api.createCategory.mockResolvedValue({ category: { ...gym, id: "pets", name: "Pets", slug: "pets", glyph: "paw", tone: "amber" }, existed: false })
    render(<MyCategories />)
    await screen.findByText("Gym")
    await userEvent.click(screen.getByRole("button", { name: "New category" }))
    await userEvent.type(screen.getByRole("textbox", { name: "New category" }), "pets")
    await userEvent.click(screen.getByRole("button", { name: "Add" }))
    expect(api.createCategory).toHaveBeenCalledWith("pets")
    expect(await screen.findByText("Pets")).toBeTruthy()
  })

  it("renames one", async () => {
    api.renameCategory.mockResolvedValue({ ...gym, name: "Fitness" })
    render(<MyCategories />)
    await userEvent.click(await screen.findByRole("button", { name: "Rename Gym" }))
    const field = screen.getByRole("textbox", { name: "New name for Gym" })
    await userEvent.clear(field)
    await userEvent.type(field, "Fitness{Enter}")
    expect(api.renameCategory).toHaveBeenCalledWith("gym", "Fitness")
    expect(await screen.findByText("Fitness")).toBeTruthy()
  })

  it("says what deleting will move before deleting", async () => {
    api.categoryUsage.mockResolvedValue({ transactions: 3, budgets: 1, rules: 0 })
    api.deleteCategory.mockResolvedValue({ movedTo: food, transactions: 3, budgets: 1, rules: 0 })
    render(<MyCategories />)
    await userEvent.click(await screen.findByRole("button", { name: "Delete Gym" }))
    expect(await screen.findByText(/3 transactions will move to Other\. Its budget will be removed\./)).toBeTruthy()
    expect(api.deleteCategory).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole("button", { name: "Delete" }))
    expect(api.deleteCategory).toHaveBeenCalledWith("gym")
    expect(await screen.findByText("You haven’t made any yet.")).toBeTruthy()
  })
})

describe("describeUsage", () => {
  it("puts it in words", () => {
    expect(describeUsage({ transactions: 0, budgets: 0, rules: 0 })).toBe("Nothing uses it yet.")
    expect(describeUsage({ transactions: 1, budgets: 0, rules: 2 })).toBe("1 transaction will move to Other. 2 merchant rules will be removed.")
  })
})
