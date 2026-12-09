import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "../lib/apiClient"
import { AuthForm } from "./AuthForm"

const login = vi.fn()
const register = vi.fn()
const startGoogleLogin = vi.fn()
const getAuthProviders = vi.fn()

vi.mock("../api/auth", () => ({
  getAuthProviders: () => getAuthProviders(),
}))

vi.mock("./useAuth", () => ({
  useAuth: () => ({
    login,
    register,
    startGoogleLogin,
    user: null,
    isLoading: false,
    isAuthenticated: false,
    logout: vi.fn(),
    refreshUser: vi.fn(),
  }),
}))

describe("Auth form", () => {
  afterEach(() => cleanup())

  beforeEach(() => {
    vi.clearAllMocks()
    getAuthProviders.mockResolvedValue({ google: true })
    localStorage.clear()
    sessionStorage.clear()
  })

  it("renders login fields and switches to signup and back", async () => {
    render(<AuthForm />)
    expect(screen.getByRole("button", { name: "Continue" })).toBeTruthy()
    expect(screen.getByLabelText("Email")).toBeTruthy()
    expect(screen.getByLabelText("Password")).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Sign up" }))
    expect(screen.getByLabelText("Confirm password")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Create account" })).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Log in" }))
    // It slides closed, then leaves the page.
    await waitFor(() => expect(screen.queryByLabelText("Confirm password")).toBeNull())
  })

  it("rejects an invalid email and mismatched passwords without calling auth", async () => {
    render(<AuthForm />)
    await userEvent.type(screen.getByLabelText("Email"), "not-an-email")
    await userEvent.type(screen.getByLabelText("Password"), "password123")
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(screen.getByRole("alert").textContent).toContain("valid email")
    expect(login).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole("button", { name: "Sign up" }))
    await userEvent.clear(screen.getByLabelText("Email"))
    await userEvent.type(screen.getByLabelText("Email"), "vaibhav@example.com")
    await userEvent.type(screen.getByLabelText("Confirm password"), "different1")
    await userEvent.click(screen.getByRole("button", { name: "Create account" }))
    expect(screen.getByRole("alert").textContent).toContain("do not match")
    expect(register).not.toHaveBeenCalled()
    expect(localStorage.getItem("milo_session")).toBeNull()
    expect(sessionStorage.length).toBe(0)
  })

  it("shows login and signup errors from the backend", async () => {
    login.mockRejectedValue(new ApiError("Invalid email or password.", 401))
    register.mockRejectedValue(new ApiError("An account with this email already exists.", 409))
    render(<AuthForm />)
    await userEvent.type(screen.getByLabelText("Email"), "vaibhav@example.com")
    await userEvent.type(screen.getByLabelText("Password"), "password123")
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Invalid email or password.")
    expect(login).toHaveBeenCalledWith("vaibhav@example.com", "password123")

    await userEvent.click(screen.getByRole("button", { name: "Sign up" }))
    await userEvent.type(screen.getByLabelText("Confirm password"), "password123")
    await userEvent.click(screen.getByRole("button", { name: "Create account" }))
    expect(await screen.findByText("An account with this email already exists.")).toBeTruthy()
    expect(register).toHaveBeenCalledWith("vaibhav@example.com", "password123")
  })

  it("starts Google sign-in through the backend redirect", async () => {
    render(<AuthForm />)
    await userEvent.click(await screen.findByRole("button", { name: "Continue with Google" }))
    expect(startGoogleLogin).toHaveBeenCalledOnce()
    expect(startGoogleLogin.mock.calls[0]).toEqual([])
  })

  it("hides Google sign-in when the server doesn't offer it", async () => {
    getAuthProviders.mockResolvedValue({ google: false })
    render(<AuthForm />)
    await waitFor(() => expect(getAuthProviders).toHaveBeenCalled())
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull()
  })

  it("marks the field an error is about", async () => {
    render(<AuthForm />)
    await userEvent.type(screen.getByLabelText("Email"), "nope")
    await userEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true")
    await userEvent.type(screen.getByLabelText("Email"), "@example.com")
    expect(screen.queryByRole("alert")).toBeNull()
  })
})
