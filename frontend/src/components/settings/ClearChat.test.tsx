import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "../../lib/apiClient"
import { ClearChat } from "./ClearChat"

const clearWebChat = vi.fn()
vi.mock("../../api/chat", () => ({ clearWebChat: (...args: unknown[]) => clearWebChat(...args) }))

describe("Clear chat", () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it("asks once, then clears", async () => {
    clearWebChat.mockResolvedValue(12)
    render(<ClearChat />)
    await userEvent.click(screen.getByRole("button", { name: "Clear chat" }))
    expect(clearWebChat).not.toHaveBeenCalled()
    expect(screen.getByText(/can't be undone/)).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Clear messages" }))
    expect(clearWebChat).toHaveBeenCalledTimes(1)
    expect(await screen.findByText("Chat cleared.")).toBeTruthy()
  })

  it("can be cancelled", async () => {
    render(<ClearChat />)
    await userEvent.click(screen.getByRole("button", { name: "Clear chat" }))
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.getByRole("button", { name: "Clear chat" })).toBeTruthy()
    expect(clearWebChat).not.toHaveBeenCalled()
  })

  it("shows a failure and lets you try again", async () => {
    clearWebChat.mockRejectedValueOnce(new ApiError("Too many requests", 429))
    render(<ClearChat />)
    await userEvent.click(screen.getByRole("button", { name: "Clear chat" }))
    await userEvent.click(screen.getByRole("button", { name: "Clear messages" }))
    expect((await screen.findByRole("alert")).textContent).toBe("Too many requests")
    expect(screen.getByRole("button", { name: "Clear messages" })).toBeTruthy()
  })
})
