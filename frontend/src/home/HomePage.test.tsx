import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { HomePage } from "./HomePage"

vi.mock("../auth/useAuth", () => ({
  useAuth: () => ({
    login: vi.fn(),
    register: vi.fn(),
    startGoogleLogin: vi.fn(),
    user: null,
    isLoading: false,
    isAuthenticated: false,
    logout: vi.fn(),
    refreshUser: vi.fn(),
  }),
}))

vi.mock("../api/auth", () => ({
  getAuthProviders: () => Promise.resolve({ google: false }),
}))

describe("Homepage", () => {
  afterEach(() => cleanup())
  beforeEach(() => vi.clearAllMocks())

  it("says what Milo is, with no form until asked", () => {
    render(<HomePage />)
    expect(screen.getByRole("heading", { level: 1, name: "Your money, one message at a time." })).toBeTruthy()
    expect(screen.getByRole("heading", { name: "As easy as texting a friend." })).toBeTruthy()
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.queryByLabelText("Email")).toBeNull()
  })

  it("opens the login form in a modal from Log in", async () => {
    render(<HomePage />)
    await userEvent.click(screen.getAllByRole("button", { name: "Log in" })[0]!)
    const dialog = screen.getByRole("dialog", { name: "Welcome back" })
    expect(within(dialog).getByLabelText("Email")).toBeTruthy()
    expect(within(dialog).queryByLabelText("Confirm password")).toBeNull()
  })

  it("opens sign-up from Get started, and closes", async () => {
    render(<HomePage />)
    await userEvent.click(screen.getAllByRole("button", { name: "Get started free" })[0]!)
    const dialog = screen.getByRole("dialog", { name: "Create your account" })
    expect(within(dialog).getByLabelText("Confirm password")).toBeTruthy()
    await userEvent.click(within(dialog).getByRole("button", { name: "Close" }))
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})
